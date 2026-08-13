import fs from 'fs';
import path from 'path';
import type { PortfolioData } from './types';
import { seedData } from './seed';

const GITHUB_API = 'https://api.github.com';

function getConfig() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO; // owner/repo
  const branch = process.env.GITHUB_BRANCH || 'main';
  const filePath = process.env.DATA_FILE_PATH || 'data/portfolio.json';
  return { token, repo, branch, filePath };
}

function localFilePath() {
  const { filePath } = getConfig();
  return path.join(process.cwd(), filePath);
}

function readLocal(): PortfolioData {
  const p = localFilePath();
  if (!fs.existsSync(p)) {
    const dir = path.dirname(p);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(p, JSON.stringify(seedData, null, 2));
    return seedData;
  }
  const raw = fs.readFileSync(p, 'utf-8');
  return JSON.parse(raw) as PortfolioData;
}

function writeLocal(data: PortfolioData) {
  const p = localFilePath();
  const dir = path.dirname(p);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 2));
}

/**
 * Reads the portfolio JSON data.
 * Uses GitHub Contents API if GITHUB_TOKEN is set, otherwise falls back to
 * a local file at DATA_FILE_PATH (relative to project root).
 */
export async function readData(): Promise<PortfolioData> {
  const { token, repo, branch, filePath } = getConfig();

  if (!token || !repo) {
    return readLocal();
  }

  const url = `${GITHUB_API}/repos/${repo}/contents/${filePath}?ref=${branch}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
    },
    cache: 'no-store',
  });

  if (res.status === 404) {
    // File doesn't exist yet: create it with seed data.
    await writeData(seedData);
    return seedData;
  }

  if (!res.ok) {
    throw new Error(`GitHub read failed: ${res.status} ${await res.text()}`);
  }

  const json = await res.json();
  const content = Buffer.from(json.content, 'base64').toString('utf-8');
  return JSON.parse(content) as PortfolioData;
}

/**
 * Writes the portfolio JSON data.
 * Uses GitHub Contents API if GITHUB_TOKEN is set (commits the change),
 * otherwise falls back to writing a local file.
 */
export async function writeData(data: PortfolioData): Promise<void> {
  const { token, repo, branch, filePath } = getConfig();

  if (!token || !repo) {
    writeLocal(data);
    return;
  }

  const url = `${GITHUB_API}/repos/${repo}/contents/${filePath}?ref=${branch}`;

  // Get current file sha, if it exists.
  let sha: string | undefined;
  const getRes = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
    },
    cache: 'no-store',
  });
  if (getRes.ok) {
    const getJson = await getRes.json();
    sha = getJson.sha;
  } else if (getRes.status !== 404) {
    throw new Error(`GitHub sha lookup failed: ${getRes.status} ${await getRes.text()}`);
  }

  const content = Buffer.from(JSON.stringify(data, null, 2), 'utf-8').toString('base64');

  const putRes = await fetch(`${GITHUB_API}/repos/${repo}/contents/${filePath}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: 'update portfolio data',
      content,
      branch,
      ...(sha ? { sha } : {}),
    }),
  });

  if (!putRes.ok) {
    throw new Error(`GitHub write failed: ${putRes.status} ${await putRes.text()}`);
  }
}
