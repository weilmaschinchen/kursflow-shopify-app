'use strict';

export const up = async (queryInterface, Sequelize) => {
	await queryInterface.createTable('processed_customers', {
		id: {
			type: Sequelize.INTEGER,
			autoIncrement: true,
			primaryKey: true,
		},
		shop_domain: {
			type: Sequelize.STRING(255),
			allowNull: false,
		},
		shopify_customer_id: {
			type: Sequelize.STRING(64),
			allowNull: false,
		},
		kursflow_customer_id: {
			type: Sequelize.STRING(64),
			allowNull: true,
		},
		status: {
			type: Sequelize.ENUM('synced', 'failed', 'skipped'),
			allowNull: false,
			defaultValue: 'synced',
		},
		error_message: {
			type: Sequelize.TEXT,
			allowNull: true,
		},
		created_at: {
			type: Sequelize.DATE,
			allowNull: false,
			defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
		},
		updated_at: {
			type: Sequelize.DATE,
			allowNull: false,
			defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
		},
	});

	await queryInterface.addIndex('processed_customers', ['shop_domain', 'shopify_customer_id'], {
		unique: true,
		name: 'processed_customers_shop_domain_customer_id_unique',
	});
};

export const down = async (queryInterface) => {
	await queryInterface.dropTable('processed_customers');
};
