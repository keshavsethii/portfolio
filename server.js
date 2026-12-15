const express = require('express');
const path = require('node:path');
const pages = require('./routes/pages');

const app = express();
const port = process.env.PORT || 3000;

app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use('/fonts', express.static(path.join(__dirname, 'node_modules/@fontsource-variable/space-grotesk/files')));
app.use(express.static(path.join(__dirname, 'public')));
app.use(pages);

app.use((request, response) => {
  response.status(404).render('404', { title: 'Page not found' });
});

app.listen(port, () => {
  console.log(`Portfolio listening on port ${port}`);
});
