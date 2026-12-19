// Tabel events (SRS 6.4 - Tabel 6.3)
module.exports = (sequelize, DataTypes) => {
  const Event = sequelize.define('Event', {
    id_event: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    id_organizer: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    judul: {
      type: DataTypes.STRING(150),
      allowNull: false,
      validate: { notEmpty: true }
    },
    deskripsi: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    genre: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    nama_venue: {
      type: DataTypes.STRING(150),
      allowNull: false
    },
    kota: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    alamat_venue: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    tanggal_mulai: {
      type: DataTypes.DATE,
      allowNull: false
    },
    tanggal_selesai: {
      type: DataTypes.DATE,
      allowNull: false
    },
    poster_url: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    status: {
      type: DataTypes.ENUM('DRAFT', 'PUBLISHED', 'SELESAI', 'DIBATALKAN'),
      allowNull: false,
      defaultValue: 'DRAFT'
    },
    // FALSE berarti event telah di-soft-delete (NFR-09).
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    }
  }, {
    tableName: 'events',
    timestamps: true,
    indexes: [
      { fields: ['judul'] },
      { fields: ['genre'] },
      { fields: ['kota'] }
    ],
    validate: {
      tanggalSelesaiSetelahMulai() {
        if (this.tanggal_mulai && this.tanggal_selesai
          && new Date(this.tanggal_selesai) < new Date(this.tanggal_mulai)) {
          throw new Error('tanggal_selesai tidak boleh lebih awal dari tanggal_mulai.');
        }
      }
    }
  });

  Event.associate = (models) => {
    Event.belongsTo(models.User, {
      foreignKey: 'id_organizer',
      as: 'organizer',
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE'
    });
    Event.hasMany(models.Lineup, {
      foreignKey: 'id_event',
      as: 'lineups',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE'
    });
    Event.hasMany(models.TicketCategory, {
      foreignKey: 'id_event',
      as: 'ticket_categories',
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE'
    });
    Event.hasMany(models.Review, {
      foreignKey: 'id_event',
      as: 'reviews',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE'
    });
  };

  return Event;
};
