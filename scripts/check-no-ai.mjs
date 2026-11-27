import fs from 'node:fs'
import path from 'node:path'

// Allowed MCP packages (protocol server only — no AI SDKs or LLM calls)
const ALLOWED_PACKAGES = new Set(['@modelcontextprotocol/sdk'])

const FORBIDDEN_PACKAGES = [
  'openai',
  '@openai/agents',
  '@anthropic-ai/sdk',
  '@anthropic-ai/bedrock-sdk',
  '@anthropic-ai/vertex-sdk',
  '@google/genai',
  '@google/generative-ai',
  '@google-cloud/vertexai',
  'ai',
  '@ai-sdk/openai',
  '@ai-sdk/anthropic',
  '@ai-sdk/google',
  '@ai-sdk/google-vertex',
  '@ai-sdk/mistral',
  '@ai-sdk/groq',
  '@ai-sdk/cohere',
  '@vercel/ai',
  'langchain',
  '@langchain/core',
  '@langchain/openai',
  '@langchain/anthropic',
  '@langchain/google-genai',
  'llamaindex',
  'cohere-ai',
  'groq-sdk',
  'ollama',
  '@mistralai/mistralai',
  'mistralai',
  'replicate',
  '@huggingface/inference',
  '@aws-sdk/client-bedrock-runtime',
  '@aws-sdk/client-bedrock',
]

const FORBIDDEN_PACKAGE_PREFIXES = [
  '@openai/',
  '@anthropic-ai/',
  '@ai-sdk/',
  '@langchain/',
  'langchain-',
]

const FORBIDDEN_SOURCE_PATTERNS = [
  { label: 'OpenAI SDK import', re: /(?:from|require\s*\()\s*['"]openai(?:\/|['"])/i },
  { label: 'Anthropic SDK import', re: /(?:from|require\s*\()\s*['"]@anthropic-ai\//i },
  { label: 'Google GenAI SDK import', re: /(?:from|require\s*\()\s*['"]@google\/(?:genai|generative-ai)/i },
  { label: 'Vercel AI SDK import', re: /(?:from|require\s*\()\s*['"](?:ai|@ai-sdk\/|@vercel\/ai)/i },
  { label: 'LangChain/LlamaIndex/Groq/Ollama/Cohere/Mistral import', re: /(?:from|require\s*\()\s*['"](?:@?langchain|llamaindex|groq-sdk|ollama|cohere-ai|mistralai|@mistralai|replicate|@huggingface\/inference)/i },
  { label: 'AI SDK instantiation', re: /\bnew\s+(?:OpenAI|Anthropic|GoogleGenerativeAI|GoogleGenAI|Groq|Mistral|CohereClient|Ollama)\s*\(/ },
  { label: 'AI API host', re: /\b(?:api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com|api\.groq\.com|api\.cohere\.(?:ai|com)|api\.mistral\.ai|openrouter\.ai|api\.together\.xyz|api\.perplexity\.ai|api-inference\.huggingface\.co|api\.replicate\.com|api\.x\.ai|api\.deepseek\.com|api\.fireworks\.ai)\b/i },
  { label: 'AI env variable reference', re: /\b(?:OPENAI_API_KEY|ANTHROPIC_API_KEY|GEMINI_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY|GROQ_API_KEY|MISTRAL_API_KEY|COHERE_API_KEY|OPENROUTER_API_KEY|TOGETHER_API_KEY|PERPLEXITY_API_KEY|REPLICATE_API_TOKEN|XAI_API_KEY|DEEPSEEK_API_KEY|HUGGINGFACE_API_KEY)\b/ },
  { label: 'AI API key literal prefix', re: /\b(?:sk-ant-[A-Za-z0-9_-]{10,}|sk-proj-[A-Za-z0-9_-]{10,}|AIza[0-9A-Za-z_-]{30,}|gsk_[A-Za-z0-9]{20,}|xai-[A-Za-z0-9]{20,})\b/ },
]

const FORBIDDEN_ENV_KEY_NAMES = new Set([
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'CLAUDE_API_KEY',
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
  'GOOGLE_GENERATIVE_AI_API_KEY',
  'GROQ_API_KEY',
  'MISTRAL_API_KEY',
  'COHERE_API_KEY',
  'OPENROUTER_API_KEY',
  'TOGETHER_API_KEY',
  'PERPLEXITY_API_KEY',
  'REPLICATE_API_TOKEN',
  'XAI_API_KEY',
  'DEEPSEEK_API_KEY',
  'HUGGINGFACE_API_KEY',
  'HF_TOKEN',
])

function isForbiddenPackage(pkgName) {
  if (!pkgName || ALLOWED_PACKAGES.has(pkgName)) return false
  if (pkgName.startsWith('@modelcontextprotocol/')) return false
  if (FORBIDDEN_PACKAGES.includes(pkgName)) return true
  return FORBIDDEN_PACKAGE_PREFIXES.some((prefix) => pkgName.startsWith(prefix))
}

console.log('Checking packages, lockfile, source code, and env files for AI SDKs/keys/hosts...')

const violations = []

// 1. Check package.json
const pkgPath = path.resolve(process.cwd(), 'package.json')
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
for (const section of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
  for (const dep of Object.keys(pkg[section] || {})) {
    if (isForbiddenPackage(dep)) {
      violations.push(`Forbidden dependency in package.json (${section}): "${dep}"`)
    }
  }
}

// 2. Check package-lock.json (including transitive packages)
const lockPath = path.resolve(process.cwd(), 'package-lock.json')
if (fs.existsSync(lockPath)) {
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
  const packagesObj = lock.packages || {}
  for (const [pkgKey, meta] of Object.entries(packagesObj)) {
    if (!pkgKey) continue
    // Extract package name from e.g. "node_modules/@scope/name" or nested "node_modules/a/node_modules/b"
    const lastNm = pkgKey.lastIndexOf('node_modules/')
    const pkgName = lastNm >= 0 ? pkgKey.slice(lastNm + 'node_modules/'.length) : (meta?.name || pkgKey)
    if (isForbiddenPackage(pkgName)) {
      violations.push(`Forbidden package in package-lock.json: "${pkgName}" (${pkgKey})`)
    }
  }
}

// 3. Scan source & script files (src/, scripts/, next.config.*, etc.)
const SELF_FILE = path.resolve(process.cwd(), 'scripts', 'check-no-ai.mjs')

function scanSourceDir(dir) {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!['node_modules', '.next', '.git', '.vercel'].includes(entry.name)) {
        scanSourceDir(fullPath)
      }
      continue
    }
    if (!/\.(ts|tsx|js|mjs|cjs|jsx)$/.test(entry.name)) continue
    if (path.resolve(fullPath) === SELF_FILE) continue

    const content = fs.readFileSync(fullPath, 'utf8')
    const relPath = path.relative(process.cwd(), fullPath)
    for (const rule of FORBIDDEN_SOURCE_PATTERNS) {
      if (rule.re.test(content)) {
        violations.push(`${rule.label} detected in ${relPath}`)
      }
    }
  }
}

scanSourceDir(path.resolve(process.cwd(), 'src'))
scanSourceDir(path.resolve(process.cwd(), 'scripts'))

// Also check root JS/TS config files
for (const entry of fs.readdirSync(process.cwd(), { withFileTypes: true })) {
  if (entry.isFile() && /\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) {
    const content = fs.readFileSync(path.join(process.cwd(), entry.name), 'utf8')
    for (const rule of FORBIDDEN_SOURCE_PATTERNS) {
      if (rule.re.test(content)) {
        violations.push(`${rule.label} detected in ${entry.name}`)
      }
    }
  }
}

// 4. Scan env files (.env, .env.local, .env.example, etc.) without ever printing values
for (const entry of fs.readdirSync(process.cwd(), { withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.startsWith('.env')) continue
  const raw = fs.readFileSync(path.join(process.cwd(), entry.name), 'utf8').replace(/^\uFEFF/, '')
  const lines = raw.split(/\r?\n/)
  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) return
    const eq = trimmed.indexOf('=')
    if (eq === -1) return
    const keyName = trimmed.slice(0, eq).trim()
    const val = trimmed.slice(eq + 1).trim()
    if (FORBIDDEN_ENV_KEY_NAMES.has(keyName.toUpperCase())) {
      violations.push(`Forbidden AI env var "${keyName}" in ${entry.name}:${idx + 1}`)
    }
    if (/\b(?:sk-ant-[A-Za-z0-9_-]{10,}|sk-proj-[A-Za-z0-9_-]{10,}|AIza[0-9A-Za-z_-]{30,}|gsk_[A-Za-z0-9]{20,}|xai-[A-Za-z0-9]{20,})\b/.test(val)) {
      violations.push(`Forbidden AI API key pattern under "${keyName}" in ${entry.name}:${idx + 1}`)
    }
    if (/\b(?:api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com|api\.groq\.com|api\.mistral\.ai|openrouter\.ai)\b/i.test(val)) {
      violations.push(`Forbidden AI API host under "${keyName}" in ${entry.name}:${idx + 1}`)
    }
  })
}

if (violations.length > 0) {
  console.error('\nFAIL: Forbidden AI packages, hosts, or keys found:')
  for (const v of violations) {
    console.error(` - ${v}`)
  }
  process.exit(1)
}

console.log('PASS: Zero AI SDKs, AI API hosts, or AI keys found (@modelcontextprotocol/sdk allowed).')
