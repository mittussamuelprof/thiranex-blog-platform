const express = require('express');
const { pool } = require('./db');
const configure = require('./configure');
const app = express();
configure(app, pool);
module.exports = app;
