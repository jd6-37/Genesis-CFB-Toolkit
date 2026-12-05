// Lets Node load the dynasty pages for cli/programspages.tsx: style and image imports become empty modules.
for (const e of ['.css', '.png', '.svg', '.jpg', '.webp']) require.extensions[e] = (m) => { m.exports = ''; };
