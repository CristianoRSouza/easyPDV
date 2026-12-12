import type { NextConfig } from "next";

// O PDV roda na rede da loja: o navegador fala com o próprio Next (BFF) e com o agente TEF local
// (https://localhost:4090). Nada de terceiros em script/conexão.
// Imagens: a foto do produto é a URL de public.products.image_url (servidor de imagens da loja,
// ex.: http://127.0.0.1:3001/...), cujo host não é fixo — por isso img-src aceita http/https
// (imagem não executa código; docs/decisoes.md item 12).
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: http: https:",
  "connect-src 'self' https://localhost:4090",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  images: { unoptimized: true },
  transpilePackages: ["@easypdv/shared"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
