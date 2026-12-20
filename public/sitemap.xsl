<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="2.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html lang="id">
      <head>
        <meta charset="UTF-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <title>XML Sitemap · Arahin Karier</title>
        <style>
          body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Arial,sans-serif;background:#f8fafc;color:#0f172a;font-size:14px;line-height:1.5}
          .wrap{max-width:980px;margin:0 auto;padding:28px 20px 48px}
          .head{background:#0b4626;color:#ffffff;padding:22px 24px;border-radius:12px;margin-bottom:20px}
          .head h1{margin:0 0 6px;font-size:20px;font-weight:700;letter-spacing:-0.02em}
          .head p{margin:0;font-size:13px;color:#d1fae5}
          .head a{color:#f9c80e;text-decoration:underline}
          .meta{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px;font-size:13px;color:#475569}
          .pill{display:inline-block;padding:2px 10px;border-radius:999px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;font-weight:600;font-size:12px}
          .card{background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(15,23,42,0.04)}
          table{width:100%;border-collapse:collapse}
          th{text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;background:#f8fafc;padding:11px 14px;border-bottom:1px solid #e2e8f0}
          td{padding:10px 14px;border-bottom:1px solid #f1f5f9;vertical-align:middle}
          tr:last-child td{border-bottom:0}
          tr:hover td{background:#f8fafc}
          a.url{color:#0b4626;font-weight:600;text-decoration:none;word-break:break-all}
          a.url:hover{text-decoration:underline}
          .muted{color:#64748b;font-size:12px;white-space:nowrap}
          .back{display:inline-block;margin-bottom:14px;color:#0b4626;font-weight:600;text-decoration:none;font-size:13px}
          .back:hover{text-decoration:underline}
        </style>
      </head>
      <body>
        <div class="wrap">
          <div class="head">
            <h1>XML Sitemap · Arahin Karier</h1>
            <p>
              Peta situs resmi <a href="https://karier.arahin.biz.id/">karier.arahin.biz.id</a>
              (bagian dari ekosistem <a href="https://arahin.biz.id/">arahin.biz.id</a>) untuk Google Search Console dan mesin pencari.
            </p>
          </div>

          <xsl:if test="count(sitemap:sitemapindex/sitemap:sitemap) &gt; 0">
            <div class="meta">
              <span>Tipe: <strong>Sitemap Index (Bercabang)</strong></span>
              <span class="pill"><xsl:value-of select="count(sitemap:sitemapindex/sitemap:sitemap)"/> cabang sitemap</span>
            </div>
            <div class="card">
              <table>
                <thead>
                  <tr>
                    <th>Cabang Sitemap XML</th>
                    <th>Pembaruan Terakhir</th>
                  </tr>
                </thead>
                <tbody>
                  <xsl:for-each select="sitemap:sitemapindex/sitemap:sitemap">
                    <tr>
                      <td>
                        <a class="url">
                          <xsl:attribute name="href"><xsl:value-of select="sitemap:loc"/></xsl:attribute>
                          <xsl:value-of select="sitemap:loc"/>
                        </a>
                      </td>
                      <td class="muted"><xsl:value-of select="sitemap:lastmod"/></td>
                    </tr>
                  </xsl:for-each>
                </tbody>
              </table>
            </div>
          </xsl:if>

          <xsl:if test="count(sitemap:urlset/sitemap:url) &gt; 0">
            <a class="back" href="/sitemap.xml">&#8592; Kembali ke Sitemap Index</a>
            <div class="meta">
              <span>Tipe: <strong>URL Sitemap</strong></span>
              <span class="pill"><xsl:value-of select="count(sitemap:urlset/sitemap:url)"/> URL terindeks</span>
            </div>
            <div class="card">
              <table>
                <thead>
                  <tr>
                    <th>URL Halaman</th>
                    <th>Gambar</th>
                    <th>Prioritas</th>
                    <th>Frekuensi</th>
                    <th>Lastmod</th>
                  </tr>
                </thead>
                <tbody>
                  <xsl:for-each select="sitemap:urlset/sitemap:url">
                    <tr>
                      <td>
                        <a class="url">
                          <xsl:attribute name="href"><xsl:value-of select="sitemap:loc"/></xsl:attribute>
                          <xsl:value-of select="sitemap:loc"/>
                        </a>
                      </td>
                      <td class="muted"><xsl:value-of select="count(image:image)"/></td>
                      <td class="muted"><xsl:value-of select="sitemap:priority"/></td>
                      <td class="muted"><xsl:value-of select="sitemap:changefreq"/></td>
                      <td class="muted"><xsl:value-of select="sitemap:lastmod"/></td>
                    </tr>
                  </xsl:for-each>
                </tbody>
              </table>
            </div>
          </xsl:if>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
