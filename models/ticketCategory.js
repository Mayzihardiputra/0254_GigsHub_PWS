// Tabel ticket_categories (SRS 6.4 - Tabel 6.5)
module.exports = (sequelize, DataTypes) => {
  const TicketCategory = sequelize.define('TicketCategory', {
    id_kategori_tiket: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    id_event: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    nama_kategori: {
      type: DataTypes.STRING(50),
      allowNull: false,
      validate: { notEmpty: true }
    },
    harga: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      validate: { min: 0 },
      // PostgreSQL mengembalikan DECIMAL sebagai teks; diubah ke angka untuk JSON.
      get() {
        const value = this.getDataValue('harga');
        return value === null || value === undefined ? value : Number(value);
      }
    },
    kuota: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1 }
    },
    // Jumlah tiket pada pesanan MENUNGGU_PEMBAYARAN dan LUNAS.
    terjual: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0 }
    },
    maks_per_pesanan: {
      type: DataTypes.SMALLINT,
      allowNull: false,
      defaultValue: 5,
      validate: { min: 1, max: 10 }
    },
    mulai_jual: {
      type: DataTypes.DATE,
      allowNull: false
    },
    akhir_jual: {
      type: DataTypes.DATE,
      allowNull: false
    },
    deskripsi: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    // FALSE berarti penjualan kategori dinonaktifkan.
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    // Dua kolom VIRTUAL berikut dihitung saat dibaca, tidak disimpan di database.
    sisa_kuota: {
      type: DataTypes.VIRTUAL(DataTypes.INTEGER, ['kuota', 'terjual']),
      get() {
        return this.kuota - this.terjual;
      }
    },
    // Label status penjualan berdasarkan waktu server (FR-27, FR-30).
    status_penjualan: {
      type: DataTypes.VIRTUAL(DataTypes.STRING, ['is_active', 'mulai_jual', 'akhir_jual', 'kuota', 'terjual']),
      get() {
        const now = new Date();
        if (!this.is_active || now > new Date(this.akhir_jual)) return 'DITUTUP';
        if (this.terjual >= this.kuota) return 'HABIS';
        if (now < new Date(this.mulai_jual)) return 'BELUM_DIJUAL';
        return 'DIJUAL';
      }
    }
  }, {
    tableName: 'ticket_categories',
    timestamps: true,
    indexes: [
      // Nama kategori unik dalam satu event (FR-26).
      { unique: true, fields: ['id_event', 'nama_kategori'] }
    ],
    validate: {
      terjualTidakMelebihiKuota() {
        if (this.terjual > this.kuota) {
          throw new Error('terjual tidak boleh melebihi kuota.');
        }
      },
      akhirJualSetelahMulaiJual() {
        if (this.mulai_jual && this.akhir_jual
          && new Date(this.akhir_jual) <= new Date(this.mulai_jual)) {
          throw new Error('akhir_jual harus lebih besar dari mulai_jual.');
        }
      }
    }
  });

  TicketCategory.associate = (models) => {
    TicketCategory.belongsTo(models.Event, {
      foreignKey: 'id_event',
      as: 'event',
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE'
    });
    TicketCategory.hasMany(models.Order, {
      foreignKey: 'id_kategori_tiket',
      as: 'orders',
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE'
    });
  };

  return TicketCategory;
};
