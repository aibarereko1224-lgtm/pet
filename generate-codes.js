import { randomInt } from 'node:crypto';
import { open, unlink } from 'node:fs/promises';

const COUNT = 1000;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PLACEHOLDER_URL = 'https://你的Netlify网址.netlify.app';

function getSiteUrl(value) {
  if (!value) return PLACEHOLDER_URL;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('请提供不含登录信息的 HTTPS 工具网址。');
  }
  return url.href;
}

function generateCodes() {
  const codes = new Set();
  while (codes.size < COUNT) {
    const suffix = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    codes.add(`ITABAG-${suffix.slice(0, 4)}-${suffix.slice(4)}`);
  }
  return [...codes];
}

async function writeOutputs(outputs) {
  const created = [];
  try {
    for (const [name, content] of outputs) {
      const path = new URL(name, import.meta.url);
      const file = await open(path, 'wx', 0o600);
      created.push(path);
      try {
        await file.writeFile(content, 'utf8');
      } finally {
        await file.close();
      }
    }
  } catch (error) {
    await Promise.allSettled(created.map((path) => unlink(path)));
    throw error;
  }
}

try {
  const site = getSiteUrl(process.argv[2] || process.env.ITABAG_SITE_URL);
  const codes = generateCodes();
  const values = codes.map((code) => `  ('${code}')`).join(',\n');
  const sql = `-- 请先在 Supabase 执行 schema.sql。重复导入不会重置已用次数。\nINSERT INTO public.activation_codes (code) VALUES\n${values}\nON CONFLICT (code) DO NOTHING;\n`;
  const cards = codes.map((code) => `工具网址：${site} 专属激活码：${code}`).join('\n') + '\n';
  await writeOutputs([['codes.sql', sql], ['xhs_cards.txt', cards]]);
  console.log(`已生成 ${COUNT} 个激活码，并写入 codes.sql 和 xhs_cards.txt。`);
  if (site === PLACEHOLDER_URL) console.log('发货文本使用占位网址，发货前请替换为实际站点网址。');
} catch (error) {
  console.error(error?.code === 'EEXIST'
    ? '输出文件已存在。请先移走 codes.sql 和 xhs_cards.txt 再生成下一批。'
    : '生成失败，请检查 HTTPS 网址和输出文件的写入权限。');
  process.exitCode = 1;
}
