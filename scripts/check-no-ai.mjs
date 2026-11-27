import fs from 'node:fs'
import path from 'node:path'

const FORBIDDEN_PACKAGES = [
  'openai',
  '@openai',
  '@anthropic-ai/sdk',
  '@anthropic-ai',
  '@google/genai',
  '@google/generative-ai',
  'langchain',
  '@langchain',
  'cohere-ai',
  'groq-sdk',
  'ollama',
  'mistralai',
]

const FORBIDDEN_IMPORT_PATTERNS = [
  /from\s+['"]openai['"]/i,
  /require\(['"]openai['"]\)/i,
  /from\s+['"]@anthropic-ai/i,
  /require\(['"]@anthropic-ai/i,
  /from\s+['"]@google\/generative-ai['"]/i,
  /from\s+['"]@google\/genai['"]/i,
  /from\s+['"]langchain/i,
  /new\s+OpenAI\(/i,
  /new\s+Anthropic\(/i,
  /GoogleGenerativeAI/i,
]

console.log('🔍 Checking for forbidden AI packages & SDK imports...')

// 1. Inspect package.json
const pkgPath = path.resolve(process.cwd(), 'package.json')
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
const allDeps = {
  ...(pkg.dependencies || {}),
  ...(pkg.devDependencies || {}),
}

let violations = []

for (const dep of Object.keys(allDeps)) {
  for (const forbidden of FORBIDDEN_PACKAGES) {
    if (dep === forbidden || dep.startsWith(`${forbidden}/`)) {
      violations.push(`Forbidden dependency found in package.json: "${dep}"`)
    }
  }
}

// 2. Scan source files in src/
function scanDir(dir) {
  if (!fs.existsSync(dir)) return
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== '.next') {
        scanDir(fullPath)
      }
    } else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) {
      if (entry.name === 'check-no-ai.mjs') continue
      const content = fs.readFileSync(fullPath, 'utf8')
      for (const pattern of FORBIDDEN_IMPORT_PATTERNS) {
        if (pattern.test(content)) {
          const relPath = path.relative(process.cwd(), fullPath)
          violations.push(`Forbidden AI SDK usage matched ${pattern} in ${relPath}`)
        }
      }
    }
  }
}

scanDir(path.resolve(process.cwd(), 'src'))
scanDir(path.resolve(process.cwd(), 'scripts'))

if (violations.length > 0) {
  console.error('\n❌ HARD CONSTRAINT VIOLATION: AI SDKs detected inside the app!')
  for (const v of violations) {
    console.error(`   - ${v}`)
  }
  process.exit(1)
}

console.log('✅ Pass: Zero AI SDKs or internal LLM calls found. Constraint #1 verified!')
