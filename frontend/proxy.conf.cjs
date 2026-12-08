module.exports = {
  '/api/**': { target: process.env.ASSETFLOW_API_PROXY_TARGET || 'http://localhost:8080', changeOrigin: true },
};
