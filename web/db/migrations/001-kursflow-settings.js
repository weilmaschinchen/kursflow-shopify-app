'use strict';

export const up = async (queryInterface, Sequelize) => {
  await queryInterface.createTable('kursflow_settings', {
    id: {
      type: Sequelize.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    shop_domain: {
      type: Sequelize.STRING(255),
      allowNull: false,
      unique: true,
    },
    tenant_slug: {
      type: Sequelize.STRING(100),
      allowNull: true,
    },
    api_key_encrypted: {
      type: Sequelize.TEXT,
      allowNull: true,
    },
    layout: {
      type: Sequelize.STRING(20),
      allowNull: false,
      defaultValue: 'liste',
    },
    last_connection_status: {
      type: Sequelize.STRING(20),
      allowNull: true,
    },
    last_connection_at: {
      type: Sequelize.DATEONLY,
      allowNull: true,
    },
    created_at: {
      type: Sequelize.DATEONLY,
      allowNull: false,
      defaultValue: Sequelize.NOW,
    },
    updated_at: {
      type: Sequelize.DATEONLY,
      allowNull: false,
      defaultValue: Sequelize.NOW,
    },
  });

  await queryInterface.createTable('processed_orders', {
    id: {
      type: Sequelize.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    shop_domain: {
      type: Sequelize.STRING(255),
      allowNull: false,
    },
    shopify_order_id: {
      type: Sequelize.STRING(64),
      allowNull: false,
    },
    kursflow_booking_ids: {
      type: Sequelize.JSON,
      allowNull: true,
    },
    status: {
      type: Sequelize.ENUM('linked', 'failed', 'skipped'),
      allowNull: false,
      defaultValue: 'skipped',
    },
    error_message: {
      type: Sequelize.TEXT,
      allowNull: true,
    },
    created_at: {
      type: Sequelize.DATEONLY,
      allowNull: false,
      defaultValue: Sequelize.NOW,
    },
  });

  await queryInterface.addIndex('processed_orders', ['shop_domain', 'shopify_order_id'], {
    unique: true,
    name: 'processed_orders_shop_domain_order_id_unique',
  });
};

export const down = async (queryInterface, Sequelize) => {
  await queryInterface.dropTable('processed_orders');
  await queryInterface.dropTable('kursflow_settings');
};
