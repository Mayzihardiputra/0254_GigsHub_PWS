// Tabel lineups (SRS 6.4 - Tabel 6.4)
module.exports = (sequelize, DataTypes) => {
  const Lineup = sequelize.define('Lineup', {
    id_lineup: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    id_event: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    nama_artis: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: { notEmpty: true }
    },
    genre: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    panggung: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    waktu_mulai: {
      type: DataTypes.DATE,
      allowNull: false
    },
    waktu_selesai: {
      type: DataTypes.DATE,
      allowNull: false
    },
    urutan_tampil: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1 }
    },
    deskripsi: {
      type: DataTypes.TEXT,
      allowNull: true
    }
  }, {
    tableName: 'lineups',
    timestamps: true,
    indexes: [{ fields: ['nama_artis'] }],
    validate: {
      waktuSelesaiSetelahMulai() {
        if (this.waktu_mulai && this.waktu_selesai
          && new Date(this.waktu_selesai) <= new Date(this.waktu_mulai)) {
          throw new Error('waktu_selesai harus lebih besar dari waktu_mulai.');
        }
      }
    }
  });

  Lineup.associate = (models) => {
    Lineup.belongsTo(models.Event, {
      foreignKey: 'id_event',
      as: 'event',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE'
    });
  };

  return Lineup;
};
