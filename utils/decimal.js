/**
 * Getter kolom DECIMAL. PostgreSQL mengembalikan DECIMAL sebagai teks,
 * sehingga diubah ke angka agar response JSON berisi number.
 */
const decimalGetter = (name) => function getDecimal() {
  const value = this.getDataValue(name);
  return value === null || value === undefined ? value : Number(value);
};

module.exports = { decimalGetter };
