/** @type {import('next').NextConfig} */

const nextConfig = {
    reactStrictMode: true,
    serverExternalPackages: ["pdf-parse", "@napi-rs/canvas"],
}

module.exports = nextConfig