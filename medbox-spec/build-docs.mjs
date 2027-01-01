#!/usr/bin/env node
/**
 * medbox-spec · OpenAPI 契约 lint + 可读 WebUI 生成
 *
 * 事实源：openapi/02*.yaml（10 份模块契约）+ openapi/common.yaml（公共组件，被各模块 $ref）
 * 生成物：openapi/api-docs-<模块>.html（Redocly build-docs 输出，**不入 Git**，靠本脚本重建）
 *
 * 用法（在本目录 medbox-spec/ 下）：
 *   npm ci              # 首次装依赖（@redocly/cli 已锁版本）
 *   npm run docs        # lint + build（默认）
 *   npm run docs:lint   # 只 lint
 *   npm run docs:build  # 只 build
 *
 * 设计约束：
 *   - 生成物与契约同目录，README / 分册里 "openapi/api-docs-*.html" 的引用路径保持有效；
 *     因此仓库 .gitignore 必须排掉 api-docs-*.html，否则会被手工改到、进而与 yaml 漂移。
 *   - 不依赖 redocly 的 .bin shim（Windows 的 .cmd 需要 shell），直接用 node 跑 CLI 入口。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const openapiDir = join(here, 'openapi');
const cliJs = join(here, 'node_modules', '@redocly', 'cli', 'bin', 'cli.js');

/** 模块契约：02a~02j。common.yaml 是公共组件、redocly.yaml 是 lint 配置，都不是独立接口文档。 */
const MODULE_RE = /^02[a-z]-[a-z0-9-]+\.yaml$/;
/** 生成物命名：api-docs-<契约基名>.html */
const OUT_PREFIX = 'api-docs-';

const flags = new Set(process.argv.slice(2));
const lintOnly = flags.has('--lint-only');
const buildOnly = flags.has('--build-only');
const doLint = !buildOnly;
const doBuild = !lintOnly;

function redocly(...cliArgs) {
  execFileSync(process.execPath, [cliJs, ...cliArgs], {
    cwd: openapiDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}

if (!existsSync(cliJs)) {
  console.error('[x] 未安装 @redocly/cli：请先在 medbox-spec/ 下执行 npm ci');
  process.exit(1);
}

const contracts = readdirSync(openapiDir).filter((f) => MODULE_RE.test(f)).sort();

if (contracts.length === 0) {
  console.error('[x] openapi/ 下没找到 02*.yaml 契约，生成中止');
  process.exit(1);
}

console.log('[i] 契约 ' + contracts.length + ' 份：' + contracts.join(', '));

if (doLint) {
  console.log('[1/2] redocly lint ...');
  try {
    const out = redocly('lint', ...contracts);
    if (out && out.trim()) console.log(out.trim());
    console.log('[ok] lint 零告警');
  } catch (err) {
    console.error('[x] lint 失败：');
    console.error((err.stdout || '') + (err.stderr || ''));
    process.exit(err.status || 1);
  }
}

if (doBuild) {
  console.log('[2/2] redocly build-docs ...');
  const expected = new Set(contracts.map((f) => OUT_PREFIX + f.replace(/\.yaml$/, '.html')));
  for (const f of contracts) {
    const out = OUT_PREFIX + f.replace(/\.yaml$/, '.html');
    redocly('build-docs', f, '-o', out);
    const size = statSync(join(openapiDir, out)).size;
    console.log('  ' + out + '  (' + (size / 1024).toFixed(0) + ' KB)');
  }
  // 清掉已没有对应契约的孤儿生成物（生成物不入 Git，留着只会误导）
  for (const f of readdirSync(openapiDir)) {
    if (f.startsWith(OUT_PREFIX) && f.endsWith('.html') && !expected.has(f)) {
      rmSync(join(openapiDir, f));
      console.log('  (清理孤儿生成物 ' + f + ')');
    }
  }
  console.log('[ok] WebUI 生成完成');
}