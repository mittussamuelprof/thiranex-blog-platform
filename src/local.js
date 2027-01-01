const app = require('./app');
const port = Number(process.env.PORT || 3004);
app.listen(port, '127.0.0.1', () => console.log('Listening on http://127.0.0.1:' + port));
