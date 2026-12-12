export type GitHubConfig = {
  token: string;
  owner: string;
  repo: string;
  branch: string;
};

export type GitTreeEntry = {
  path: string;
  mode: string;
  type: "blob" | "tree" | "commit";
  sha: string;
  size?: number;
};

export type GitCommitSummary = {
  sha: string;
  shortSha: string;
  message: string;
  date: string;
  author: string;
  url: string;
};

export class GitHubApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
  }
}

export class GitHubConflictError extends Error {
  readonly currentHeadSha: string;
  constructor(currentHeadSha: string, message = "A newer revision was published while you were editing.") {
    super(message);
    this.name = "GitHubConflictError";
    this.currentHeadSha = currentHeadSha;
  }
}

export function getGitHubConfig(): GitHubConfig | null {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) return null;
  const previewBranch =
    process.env.VERCEL_ENV === "preview"
      ? process.env.VERCEL_GIT_COMMIT_REF?.trim()
      : undefined;
  return {
    token,
    owner: process.env.GITHUB_OWNER?.trim() || "thepushkarp",
    repo: process.env.GITHUB_REPO?.trim() || "in-map",
    branch: process.env.GITHUB_BRANCH?.trim() || previewBranch || "main",
  };
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

// Bounded LRU caches for immutable Git objects (commitSha -> public/sites blob map, blobSha -> bytes)
const MAX_CACHED_TREES = 32;
const MAX_CACHED_BLOBS = 24;

function putBounded<K, V>(map: Map<K, V>, key: K, value: V, limit: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > limit) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function encodeGitRefPath(branch: string): string {
  return branch
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export class GitHubClient {
  private readonly config: GitHubConfig;
  private readonly fetchImpl: FetchLike;
  private readonly publicSitesTreeCache = new Map<string, Map<string, string>>();
  private readonly blobBytesCache = new Map<string, Buffer>();

  constructor(config: GitHubConfig, fetchImpl: FetchLike = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  private get apiBase(): string {
    return `https://api.github.com/repos/${encodeURIComponent(this.config.owner)}/${encodeURIComponent(this.config.repo)}`;
  }

  private async requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.fetchImpl(`${this.apiBase}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${this.config.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "in-map-curator-studio",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });

    if (!res.ok) {
      let detail = res.statusText;
      try {
        const body = (await res.json()) as { message?: string };
        if (body.message) detail = body.message;
      } catch {
        // ignore non-json error body
      }
      throw new GitHubApiError(res.status, `GitHub API ${res.status}: ${detail}`);
    }
    return (await res.json()) as T;
  }

  async getBranchHeadSha(): Promise<string> {
    const ref = await this.requestJson<{ object: { sha: string } }>(
      `/git/ref/heads/${encodeGitRefPath(this.config.branch)}`,
    );
    return ref.object.sha;
  }

  async getCommitTreeSha(commitSha: string): Promise<string> {
    const commit = await this.requestJson<{ tree: { sha: string } }>(
      `/git/commits/${encodeURIComponent(commitSha)}`,
    );
    return commit.tree.sha;
  }

  /**
   * Traverses a directory path non-recursively from a root tree SHA so large sibling directories
   * (such as `public/terrain/`) can never trigger GitHub's recursive tree truncation limit.
   */
  async getSubtreeEntries(rootTreeSha: string, pathSegments: readonly string[]): Promise<GitTreeEntry[]> {
    let currentTreeSha = rootTreeSha;
    for (const segment of pathSegments) {
      const tree = await this.requestJson<{ tree: GitTreeEntry[] }>(
        `/git/trees/${encodeURIComponent(currentTreeSha)}`,
      );
      const child = tree.tree.find((entry) => entry.type === "tree" && entry.path === segment);
      if (!child) return [];
      currentTreeSha = child.sha;
    }
    const targetTree = await this.requestJson<{ tree: GitTreeEntry[] }>(
      `/git/trees/${encodeURIComponent(currentTreeSha)}`,
    );
    return targetTree.tree;
  }

  /** Finds a single file's blob SHA inside a commit using non-recursive subtree traversal. */
  async getFileBlobShaAtCommit(commitSha: string, repoPath: string): Promise<string | null> {
    const segments = repoPath.split("/").filter(Boolean);
    if (segments.length === 0) return null;
    if (segments.length === 3 && segments[0] === "public" && segments[1] === "sites") {
      const sitesMap = await this.getPublicSitesBlobMap(commitSha);
      return sitesMap.get(segments[2]) ?? null;
    }
    const filename = segments[segments.length - 1];
    const dirSegments = segments.slice(0, -1);
    const rootTreeSha = await this.getCommitTreeSha(commitSha);
    const entries = await this.getSubtreeEntries(rootTreeSha, dirSegments);
    const match = entries.find((e) => e.type === "blob" && e.path === filename);
    return match ? match.sha : null;
  }

  /** Reads blob bytes via Git Blobs API (supports files >1 MB cleanly, up to 100 MB), cached by immutable blobSha. */
  async getBlobBytes(blobSha: string): Promise<Buffer> {
    const cached = this.blobBytesCache.get(blobSha);
    if (cached) return cached;

    const blob = await this.requestJson<{ content: string; encoding: string }>(
      `/git/blobs/${encodeURIComponent(blobSha)}`,
    );
    if (blob.encoding !== "base64") {
      throw new GitHubApiError(500, `Unexpected Git blob encoding: ${blob.encoding}`);
    }
    const bytes = Buffer.from(blob.content.replace(/\n/g, ""), "base64");
    putBounded(this.blobBytesCache, blobSha, bytes, MAX_CACHED_BLOBS);
    return bytes;
  }

  async getBlobUtf8(blobSha: string): Promise<string> {
    const bytes = await this.getBlobBytes(blobSha);
    return bytes.toString("utf8");
  }

  /** Returns a map of filename -> blobSha for `public/sites/` at a pinned commit (cached by immutable commitSha). */
  async getPublicSitesBlobMap(commitSha: string): Promise<Map<string, string>> {
    const cached = this.publicSitesTreeCache.get(commitSha);
    if (cached) return new Map(cached);

    const rootTreeSha = await this.getCommitTreeSha(commitSha);
    const entries = await this.getSubtreeEntries(rootTreeSha, ["public", "sites"]);
    const map = new Map<string, string>();
    for (const entry of entries) {
      if (entry.type === "blob") {
        map.set(entry.path, entry.sha);
      }
    }
    putBounded(this.publicSitesTreeCache, commitSha, map, MAX_CACHED_TREES);
    return new Map(map);
  }

  async createBlobFromBuffer(buffer: Buffer): Promise<string> {
    const res = await this.requestJson<{ sha: string }>("/git/blobs", {
      method: "POST",
      body: JSON.stringify({
        content: buffer.toString("base64"),
        encoding: "base64",
      }),
    });
    return res.sha;
  }

  async createBlobFromUtf8(content: string): Promise<string> {
    const res = await this.requestJson<{ sha: string }>("/git/blobs", {
      method: "POST",
      body: JSON.stringify({
        content,
        encoding: "utf-8",
      }),
    });
    return res.sha;
  }

  /**
   * Atomically commits `data/catalogue.json` plus optional validated `public/sites/*` blobs and
   * verified deletions onto `baseSha` using a fast-forward-only ref update (`force: false`).
   */
  async commitCatalogueAtomically(params: {
    baseSha: string;
    message: string;
    catalogueJson: string;
    blobWrites: readonly { path: string; blobSha: string }[];
    deletePaths: readonly string[];
  }): Promise<{ commitSha: string; shortSha: string; committedAt: string; commitUrl: string }> {
    const parentTreeSha = await this.getCommitTreeSha(params.baseSha);
    const catalogueBlobSha = await this.createBlobFromUtf8(params.catalogueJson);

    const ops = new Map<
      string,
      { path: string; mode: "100644"; type: "blob"; sha: string | null }
    >();

    for (const deletePath of params.deletePaths) {
      ops.set(deletePath, {
        path: deletePath,
        mode: "100644",
        type: "blob",
        sha: null,
      });
    }

    for (const write of params.blobWrites) {
      ops.set(write.path, {
        path: write.path,
        mode: "100644",
        type: "blob",
        sha: write.blobSha,
      });
    }

    ops.set("data/catalogue.json", {
      path: "data/catalogue.json",
      mode: "100644",
      type: "blob",
      sha: catalogueBlobSha,
    });

    const newTree = await this.requestJson<{ sha: string }>("/git/trees", {
      method: "POST",
      body: JSON.stringify({
        base_tree: parentTreeSha,
        tree: [...ops.values()],
      }),
    });

    const newCommit = await this.requestJson<{
      sha: string;
      committer?: { date?: string };
      author?: { date?: string };
    }>("/git/commits", {
      method: "POST",
      body: JSON.stringify({
        message: params.message,
        tree: newTree.sha,
        parents: [params.baseSha],
      }),
    });

    try {
      await this.requestJson(`/git/refs/heads/${encodeGitRefPath(this.config.branch)}`, {
        method: "PATCH",
        body: JSON.stringify({
          sha: newCommit.sha,
          force: false,
        }),
      });
    } catch (err) {
      if (err instanceof GitHubApiError && (err.status === 422 || err.status === 409)) {
        // Distinguish real concurrent branch movement from repository validation/branch-rule 422 errors.
        const latestHead = await this.getBranchHeadSha().catch(() => null);
        if (latestHead && latestHead !== params.baseSha) {
          throw new GitHubConflictError(latestHead);
        }
      }
      throw err;
    }

    const committedAt =
      newCommit.committer?.date ?? newCommit.author?.date ?? new Date().toISOString();
    const commitUrl = `https://github.com/${this.config.owner}/${this.config.repo}/commit/${newCommit.sha}`;
    return {
      commitSha: newCommit.sha,
      shortSha: newCommit.sha.slice(0, 7),
      committedAt,
      commitUrl,
    };
  }

  /** Lists recent commits affecting either `data/catalogue.json` or `public/sites` so photo-only commits remain discoverable. */
  async listCatalogueCommits(limit = 30): Promise<GitCommitSummary[]> {
    type RawCommit = {
      sha: string;
      html_url: string;
      commit: {
        message: string;
        author?: { name?: string; date?: string };
        committer?: { name?: string; date?: string };
      };
    };

    const perPage = Math.min(Math.max(limit, 1), 100);
    const [catCommits, mediaCommits] = await Promise.all([
      this.requestJson<RawCommit[]>(
        `/commits?path=${encodeURIComponent("data/catalogue.json")}&sha=${encodeURIComponent(this.config.branch)}&per_page=${perPage}`,
      ),
      this.requestJson<RawCommit[]>(
        `/commits?path=${encodeURIComponent("public/sites")}&sha=${encodeURIComponent(this.config.branch)}&per_page=${perPage}`,
      ).catch(() => [] as RawCommit[]),
    ]);

    const merged = new Map<string, GitCommitSummary>();
    for (const c of [...catCommits, ...mediaCommits]) {
      if (merged.has(c.sha)) continue;
      merged.set(c.sha, {
        sha: c.sha,
        shortSha: c.sha.slice(0, 7),
        message: c.commit.message.split("\n")[0] || "Update catalogue",
        date: c.commit.committer?.date ?? c.commit.author?.date ?? "",
        author: c.commit.author?.name ?? c.commit.committer?.name ?? "Curator",
        url: c.html_url,
      });
    }

    return [...merged.values()]
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
      .slice(0, perPage);
  }
}
