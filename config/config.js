// backend/config/config.js
require("dotenv").config();

module.exports = {
  port: process.env.PORT || 5000,
  mongoURI: process.env.MONGODB_URI || "mongodb://localhost:27017/buynothing",
  jwtSecret: process.env.JWT_SECRET || "your_jwt_secret_key",
  jwtExpiration: process.env.JWT_EXPIRATION || "24h",
};
