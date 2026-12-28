// Tabel orders (SRS 6.4 - Tabel 6.6)
const { decimalGetter } = require('../utils/decimal');

module.exports = (sequelize, DataTypes) => {
  const Order = sequelize.define('Order', {
    id_order: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    // Format GH-YYYYMMDD-XXXX
    kode_order: {
      type: DataTypes.STRING(30),
      allowNull: false,
      unique: true
    },
    id_user: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    id_kategori_tiket: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    jumlah_tiket: {
      type: DataTypes.SMALLINT,
      allowNull: false,
      validate: { min: 1 }
    },
    // Harga disalin saat pesanan dibuat agar riwayat tidak berubah.
    harga_satuan: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      validate: { min: 0 },
      get: decimalGetter('harga_satuan')
    },
    total_harga: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      validate: { min: 0 },
      get: decimalGetter('total_harga')
    },
    status_order: {
      type: DataTypes.ENUM('MENUNGGU_PEMBAYARAN', 'LUNAS', 'DIBATALKAN', 'KEDALUWARSA'),
      allowNull: false,
      defaultValue: 'MENUNGGU_PEMBAYARAN'
    },
    // Waktu pesan + 30 menit (SRS 2.7).
    batas_pembayaran: {
      type: DataTypes.DATE,
      allowNull: false
    },
    tanggal_bayar: {
      type: DataTypes.DATE,
      allowNull: true
    },
    // Terisi saat status LUNAS.
    kode_eticket: {
      type: DataTypes.STRING(40),
      allowNull: true,
      unique: true
    },
    status_checkin: {
      type: DataTypes.ENUM('BELUM', 'SUDAH'),
      allowNull: false,
      defaultValue: 'BELUM'
    },
    waktu_checkin: {
      type: DataTypes.DATE,
      allowNull: true
    },
    // TRUE berarti pesanan disembunyikan dari riwayat User (soft-delete).
    is_hidden: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    }
  }, {
    tableName: 'orders',
    timestamps: true
  });

  Order.associate = (models) => {
    Order.belongsTo(models.User, {
      foreignKey: 'id_user',
      as: 'user',
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE'
    });
    Order.belongsTo(models.TicketCategory, {
      foreignKey: 'id_kategori_tiket',
      as: 'ticket_category',
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE'
    });
  };

  return Order;
};
