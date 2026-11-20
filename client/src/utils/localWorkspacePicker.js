const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  '.cache',
  '.turbo',
  'coverage',
  '__pycache__',
  '.venv',
]);

const TEXT_EXTENSIONS = new Set([
  'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'json', 'md', 'txt', 'css', 'scss',
  'html', 'htm', 'svg', 'xml', 'yaml', 'yml', 'toml', 'env', 'example',
  'prisma', 'sql', 'py', 'java', 'c', 'cpp', 'h', 'go', 'rs', 'sh', 'bat',
  'ps1', 'gitignore', 'eslintrc', 'prettierrc',
]);

const MAX_FILES = 220;
const MAX_TEXT_BYTES = 200 * 1024;

async function extractTextSafely(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const isLikelyText =
    TEXT_EXTENSIONS.has(ext) ||
    file.type.startsWith('text/') ||
    file.type.includes('json') ||
    file.type.includes('javascript') ||
    file.type.includes('xml') ||
    file.size < 4096;

  if (!isLikelyText || file.size > MAX_TEXT_BYTES) {
    return `// [${file.name}] (${file.size} bytes)`;
  }

  try {
    return await file.text();
  } catch {
    return `// Unable to read text content for ${file.name}`;
  }
}

export async function readDirectoryHandleFiles(dirHandle) {
  const collected = [];

  async function walk(handle, prefix = '') {
    if (collected.length >= MAX_FILES) return;

    for await (const [name, child] of handle.entries()) {
      if (collected.length >= MAX_FILES) break;

      if (child.kind === 'directory') {
        if (IGNORED_DIRS.has(name) || name.startsWith('.git')) continue;
        await walk(child, prefix ? `${prefix}/${name}` : name);
      } else if (child.kind === 'file') {
        const file = await child.getFile();
        const relPath = prefix ? `${prefix}/${name}` : name;
        const content = await extractTextSafely(file);
        collected.push({
          path: relPath,
          name,
          isDirectory: false,
          size: file.size,
          content,
        });
      }
    }
  }

  await walk(dirHandle, '');
  return {
    workspaceName: dirHandle.name || 'Connected Folder',
    files: collected,
  };
}

export async function normalizeFileListSelection(fileList, isFolderSelection = false) {
  const raw = Array.from(fileList || []);
  const collected = [];
  let detectedRoot = '';

  if (isFolderSelection && raw.length > 0 && raw[0].webkitRelativePath) {
    detectedRoot = raw[0].webkitRelativePath.split('/')[0] || 'Connected Folder';
  } else if (raw.length === 1) {
    detectedRoot = raw[0].name;
  } else if (raw.length > 1) {
    detectedRoot = `${raw.length} Local Files`;
  }

  for (const file of raw) {
    if (collected.length >= MAX_FILES) break;

    let relPath = file.webkitRelativePath || file.name;
    const segments = relPath.split('/');

    // Strip common root directory name on folder selection so paths mirror directory root cleanly
    if (isFolderSelection && detectedRoot && segments.length > 1 && segments[0] === detectedRoot) {
      segments.shift();
      relPath = segments.join('/');
    }

    if (segments.some((seg) => IGNORED_DIRS.has(seg))) continue;

    const content = await extractTextSafely(file);
    collected.push({
      path: relPath,
      name: file.name,
      isDirectory: false,
      size: file.size,
      content,
    });
  }

  return {
    workspaceName: detectedRoot || 'Connected Workspace',
    files: collected,
  };
}

export async function readFileHandles(handles) {
  const collected = [];
  for (const handle of handles.slice(0, MAX_FILES)) {
    const file = await handle.getFile();
    const content = await extractTextSafely(file);
    collected.push({
      path: file.name,
      name: file.name,
      isDirectory: false,
      size: file.size,
      content,
    });
  }
  return {
    workspaceName: collected.length === 1 ? collected[0].name : `${collected.length} Local Files`,
    files: collected,
  };
}
