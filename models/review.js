// Tabel reviews (SRS 6.4 - Tabel 6.7)
module.exports = (sequelize, DataTypes) => {
  const Review = sequelize.define('Review', {
    id_review: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    id_user: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    id_event: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    rating: {
      type: DataTypes.SMALLINT,
      allowNull: false,
      validate: { min: 1, max: 5 }
    },
    komentar: {
      type: DataTypes.TEXT,
      allowNull: false,
      validate: { len: [10, 500] }
    }
  }, {
    tableName: 'reviews',
    timestamps: true,
    indexes: [
      // Satu User maksimal satu ulasan per event (FR-43).
      { unique: true, fields: ['id_user', 'id_event'] }
    ]
  });

  Review.associate = (models) => {
    Review.belongsTo(models.User, {
      foreignKey: 'id_user',
      as: 'user',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE'
    });
    Review.belongsTo(models.Event, {
      foreignKey: 'id_event',
      as: 'event',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE'
    });
  };

  return Review;
};
