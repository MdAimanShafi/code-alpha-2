const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const session = require('express-session');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Session setup
app.use(session({
  secret: 'your-secret-key', // Change this to a secure key
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false } // Set to true if using HTTPS
}));

const DB = {
  products: () => JSON.parse(fs.readFileSync('./data/products.json')),
  users: () => JSON.parse(fs.readFileSync('./data/users.json')),
  orders: () => JSON.parse(fs.readFileSync('./data/orders.json')),
  carts: () => {
    try {
      return JSON.parse(fs.readFileSync('./data/carts.json'));
    } catch {
      return [];
    }
  },
  save: (file, data) => fs.writeFileSync(`./data/${file}.json`, JSON.stringify(data, null, 2))
};

// Middleware to check if user is authenticated
function requireAuth(req, res, next) {
  if (req.session.user) {
    return next();
  } else {
    res.redirect('/login.html');
  }
}

// GET / - Home page
app.get('/', (req, res) => {
  if (req.session.user) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  } else {
    res.sendFile(path.join(__dirname, 'public', 'landing.html'));
  }
});

// GET /products
app.get('/products', (req, res) => {
  const { search, category } = req.query;
  let products = DB.products();
  if (search) products = products.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  if (category && category !== 'all') products = products.filter(p => p.category === category);
  res.json(products);
});

app.get('/products/:id', (req, res) => {
  const product = DB.products().find(p => p.id == req.params.id);
  product ? res.json(product) : res.status(404).json({ error: 'Product not found' });
});

// POST /register
app.post('/register', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'All fields required' });
  const users = DB.users();
  if (users.find(u => u.email === email)) return res.status(409).json({ error: 'Email already registered' });
  const user = { id: crypto.randomUUID(), name, email, password, createdAt: new Date().toISOString() };
  users.push(user);
  DB.save('users', users);
  res.json({ message: 'Registration successful', user: { id: user.id, name, email } });
});

// POST /login
app.post('/login', (req, res) => {
  const { email, password } = req.body;
  const user = DB.users().find(u => u.email === email && u.password === password);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  req.session.user = { id: user.id, name: user.name, email: user.email };
  const carts = DB.carts();
  const userCart = carts.find(c => c.email === email);
  res.json({ message: 'Login successful', user: req.session.user, cart: userCart ? userCart.items : [] });
});

// POST /logout
app.post('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).json({ error: 'Logout failed' });
    res.json({ message: 'Logged out successfully' });
  });
});

// POST /order
app.post('/order', (req, res) => {
  const { userEmail, products, totalPrice } = req.body;
  if (!userEmail || !products || !totalPrice) return res.status(400).json({ error: 'Missing order data' });
  const order = {
    orderId: 'ORD-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
    userEmail,
    products,
    totalPrice,
    status: 'Confirmed',
    timestamp: new Date().toISOString()
  };
  const orders = DB.orders();
  orders.push(order);
  DB.save('orders', orders);
  console.log(`\n✅ NEW ORDER PLACED`);
  console.log(`   Order ID  : ${order.orderId}`);
  console.log(`   Customer  : ${userEmail}`);
  console.log(`   Total     : ₹${totalPrice}`);
  console.log(`   Items     : ${products.length}`);
  console.log(`   Time      : ${order.timestamp}\n`);
  res.json({ message: 'Order placed successfully', order });
});

// GET /orders
app.get('/orders', (req, res) => {
  const { email } = req.query;
  let orders = DB.orders();
  if (email) orders = orders.filter(o => o.userEmail === email);
  res.json(orders);
});

// GET /cart/:email
app.get('/cart/:email', (req, res) => {
  const { email } = req.params;
  const carts = DB.carts();
  const userCart = carts.find(c => c.email === email);
  res.json(userCart ? userCart.items : []);
});

// POST /cart
app.post('/cart', (req, res) => {
  const { email, items } = req.body;
  if (!email || !items) return res.status(400).json({ error: 'Missing cart data' });
  const carts = DB.carts();
  const cartIndex = carts.findIndex(c => c.email === email);
  if (cartIndex >= 0) {
    carts[cartIndex].items = items;
    carts[cartIndex].updatedAt = new Date().toISOString();
  } else {
    carts.push({ email, items, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  }
  DB.save('carts', carts);
  res.json({ message: 'Cart saved', items });
});

// DELETE /cart/:email
app.delete('/cart/:email', (req, res) => {
  const { email } = req.params;
  const carts = DB.carts();
  DB.save('carts', carts.filter(c => c.email !== email));
  res.json({ message: 'Cart cleared' });
});

app.listen(3000, () => {
  console.log('🚀 CodeAlpha E-commerce Pro running at http://localhost:3000');
});
