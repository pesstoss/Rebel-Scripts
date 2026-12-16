export default async function handler(req, res) {
  const { url } = req.query;

  if (!url) {
    return res.status(400).json({ error: 'No URL provided' });
  }

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });

    const html = await response.text();

    let name = '';
    const ogMatch = html.match(/<meta property="og:title" content="([^"]+)"/i);
    if (ogMatch && ogMatch[1]) {
      name = ogMatch[1];
    }

    name = name
      .replace(/(\s+shared\s+(a\s+)?(photo|post|video|image|link).*)/i, '')
      .replace(/\s+on\s+VERO.*$/i, '')
      .replace(/[™®]/g, '')
      .trim();

    const decodeAndClean = (str) => str
      .replace(/\\\\u([\dA-Fa-f]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\u([\dA-Fa-f]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&#x([\dA-Fa-f]+);/gi, (_, hex) => {
        const cp = parseInt(hex, 16);
        return cp > 0 && cp <= 0x10FFFF ? String.fromCodePoint(cp) : '';
      })
      .replace(/&#(\d+);/g, (_, dec) => {
        const cp = parseInt(dec, 10);
        return cp > 0 && cp <= 0x10FFFF ? String.fromCodePoint(cp) : '';
      })
      .replace(/\\[rn]/g, ' ')
      .replace(/\\"/g, '"')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f\ufe0f\u200b-\u200d\ufeff]/g, '')
      .replace(/[_#]/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .replace(/snap(?=[a-z])/gi, 'snap ')
      .replace(/\s+/g, ' ')
      .trim();

    let bio = '';
    const patterns = [
      /"bio"\s*,\s*"((?:\\.|[^"\\])+)"/gi,
      /"bio"\s*:\s*"((?:\\.|[^"\\])+)"/gi,
      /\\"bio\\"\s*,\s*\\"((?:\\\\|\\[^"]|[^\\])+)\\"/gi,
      /<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]+content=["']([^"']+)["']/gi,
      /<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["'](?:og:)?description["']/gi
    ];

    for (const pattern of patterns) {
      for (const match of html.matchAll(pattern)) {
        const candidate = decodeAndClean(match[1]);
        if (candidate && !/on VERO\s*$/i.test(candidate)) {
          bio = candidate;
          break;
        }
      }
      if (bio) break;
    }

    res.status(200).json({
      name,
      bio,
      status: response.status,
      blocked: html.includes('Just a moment...') || html.includes('cf-browser-verification')
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to scrape' });
  }
}
