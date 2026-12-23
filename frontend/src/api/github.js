import api, { isBackendUnavailableError } from './axios';
import { getMockGitHubLinks } from '../mocks/analyticsMockData';

function normalizeGitHubPayload(raw = {}) {
  const pullRequests = Array.isArray(raw.pullRequests || raw.pull_requests)
    ? (raw.pullRequests || raw.pull_requests).map((pr) => ({
        id: pr.id ?? pr.number,
        number: pr.number ?? pr.id,
        title: pr.title || 'Untitled Pull Request',
        state: String(pr.state || 'OPEN').toUpperCase(),
        reviewStatus: String(pr.reviewStatus || pr.review_status || 'REVIEW_PENDING').toUpperCase(),
        checksStatus: String(pr.checksStatus || pr.checks_status || 'PENDING').toUpperCase(),
        author: pr.author || pr.author_username || 'unknown',
        sourceBranch: pr.sourceBranch || pr.source_branch || '',
        targetBranch: pr.targetBranch || pr.target_branch || 'main',
        updatedAt: pr.updatedAt || pr.updated_at || null,
        url: pr.url || pr.html_url || '#',
      }))
    : [];

  const commits = Array.isArray(raw.commits)
    ? raw.commits.map((c) => {
        const fullSha = c.sha || c.commit_sha || '';
        return {
          sha: fullSha,
          shortSha: c.shortSha || c.short_sha || fullSha.slice(0, 7) || 'unknown',
          message: c.message || 'Commit linked to issue',
          author: c.author || c.author_name || 'Developer',
          authorUsername: c.authorUsername || c.author_username || '',
          branch: c.branch || '',
          committedAt: c.committedAt || c.committed_at || null,
          url: c.url || c.html_url || '#',
        };
      })
    : [];

  return {
    repository: raw.repository || '',
    pullRequests,
    commits,
  };
}

/**
 * Fetches linked GitHub Commits and Pull Requests for a bug ticket (`/bugs/:id/github/`),
 * falling back cleanly to Milestone 3 mock data in demo mode or when the endpoint
 * is not yet wired on the backend.
 *
 * @param {Object} options
 * @param {boolean} [options.isDemoMode=false]
 * @param {string|number} options.issueId
 * @returns {Promise<{ data: { repository: string, pullRequests: Array, commits: Array }, isMock: boolean }>}
 */
export async function getIssueGitHubStatus({ isDemoMode = false, issueId } = {}) {
  if (!issueId) {
    return {
      data: { repository: '', pullRequests: [], commits: [] },
      isMock: Boolean(isDemoMode),
    };
  }

  if (isDemoMode) {
    return {
      data: getMockGitHubLinks(issueId),
      isMock: true,
    };
  }

  try {
    const response = await api.get(`/bugs/${issueId}/github/`);
    return {
      data: normalizeGitHubPayload(response.data),
      isMock: false,
    };
  } catch (error) {
    const status = error?.response?.status;
    if (isBackendUnavailableError(error) || status === 404 || status === 501) {
      return {
        data: getMockGitHubLinks(issueId),
        isMock: true,
      };
    }
    throw error;
  }
}
