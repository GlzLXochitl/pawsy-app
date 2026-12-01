
const mysql = require('mysql2');

const conexion = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '4903', //MYSQLissy2026
  database: process.env.DB_NAME || 'pawsy_db',
  port: Number(process.env.DB_PORT || 3306),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

conexion.query('SELECT 1', (err) => {
  if (err) {
    console.error('Error al conectar con MySQL:', err.code || err.message);
    return;
  }
  console.log('¡Conectado a la base de datos MySQL con éxito!');
});

module.exports = conexion;