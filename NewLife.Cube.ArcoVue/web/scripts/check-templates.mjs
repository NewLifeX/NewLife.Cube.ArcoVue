/**
 * 模板编译自检：用构建链同一份 `@vue/compiler-sfc` 编译全部 `.vue` 模板。
 *
 * 背景：Vite 构建时若某个模板无法编译，往往只抛出 `Cannot read properties of undefined (reading 'type')`
 * 这类没有行号的错误；本脚本逐个文件编译并打印真实错误位置，便于提交前定位。
 *
 * 用法：node scripts/check-templates.mjs [src]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';

const require = createRequire(import.meta.url);
/** 皮肤依赖里没有直接的 compiler-sfc，与 Vite 插件一样从 `vue` 取同一份编译器 */
const { parse, compileTemplate } = require('vue/compiler-sfc');

const root = resolve(process.argv[2] ?? 'src');

/** 递归收集 .vue 文件 */
function collect(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) collect(full, out);
    else if (name.endsWith('.vue')) out.push(full);
  }
  return out;
}

let failed = 0;
for (const file of collect(root)) {
  const source = readFileSync(file, 'utf8');
  const { descriptor, errors: parseErrors } = parse(source, { filename: file });
  if (parseErrors.length) {
    failed += 1;
    console.error(`${relative(process.cwd(), file)} 解析失败：${parseErrors.map(String).join('；')}`);
    continue;
  }
  if (!descriptor.template) continue;

  try {
    const result = compileTemplate({ source: descriptor.template.content, filename: file, id: 'check' });
    if (!result.errors.length) continue;

    failed += 1;
    const detail = result.errors
      .map((error) => {
        const line = error.loc ? `${error.loc.start.line}:${error.loc.start.column}` : '?';
        return `${line} ${typeof error === 'string' ? error : error.message}`;
      })
      .join('；');
    console.error(`${relative(process.cwd(), file)} 编译失败：${detail}`);
  } catch (error) {
    failed += 1;
    console.error(`${relative(process.cwd(), file)} 编译异常：${error.message}`);
  }
}

if (failed) {
  console.error(`\n共 ${failed} 个模板编译失败`);
  process.exit(1);
}
console.log('全部模板编译通过');
