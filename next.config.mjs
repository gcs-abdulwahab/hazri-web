/** @type {import('next').NextConfig} */
const nextConfig = {
  // The student results page is public/results.html. Serve it at /results, the same address as the live site.
  async rewrites() {
    return [{ source: "/results", destination: "/results.html" }];
  },
};

export default nextConfig;
