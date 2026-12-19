// Tabel users (SRS 6.4 - Tabel 6.2)
module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define('User', {
    id_user: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    nama: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: { notEmpty: true }
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
      validate: { isEmail: true }
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    no_telepon: {
      type: DataTypes.STRING(20),
      allowNull: true
    },
    role: {
      type: DataTypes.ENUM('USER', 'ORGANIZER'),
      allowNull: false,
      defaultValue: 'USER'
    },
    refresh_token_hash: {
      type: DataTypes.STRING(255),
      allowNull: true
    }
  }, {
    tableName: 'users',
    timestamps: true,
    // Kolom sensitif tidak pernah ikut terambil secara default (NFR-11).
    defaultScope: {
      attributes: { exclude: ['password_hash', 'refresh_token_hash'] }
    },
    scopes: {
      withSecrets: { attributes: { include: ['password_hash', 'refresh_token_hash'] } }
    }
  });

  // Pengaman tambahan: hash tidak pernah ikut terserialisasi ke JSON response.
  User.prototype.toJSON = function toJSON() {
    const values = { ...this.get() };
    delete values.password_hash;
    delete values.refresh_token_hash;
    return values;
  };

  User.associate = (models) => {
    User.hasMany(models.Event, {
      foreignKey: 'id_organizer',
      as: 'events',
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE'
    });
    User.hasMany(models.Order, {
      foreignKey: 'id_user',
      as: 'orders',
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE'
    });
    User.hasMany(models.Review, {
      foreignKey: 'id_user',
      as: 'reviews',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE'
    });
  };

  return User;
};
