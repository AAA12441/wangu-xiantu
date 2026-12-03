import sharp from 'sharp';
for (const [n, s] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) await sharp('public/icon.svg', { density: 300 }).resize(s, s).png().toFile('public/' + n);
console.log('icons ok');
