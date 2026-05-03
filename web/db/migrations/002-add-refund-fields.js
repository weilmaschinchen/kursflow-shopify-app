'use strict';

export const up = async (queryInterface, Sequelize) => {
	await queryInterface.addColumn('processed_orders', 'refunded_at', {
		type: Sequelize.DATE,
		allowNull: true,
	});

	await queryInterface.addColumn('processed_orders', 'kursflow_refund_ids', {
		type: Sequelize.JSON,
		allowNull: true,
	});

	// Update status enum to include 'refunded' and 'refund_failed'
	// MySQL: alter enum via direct SQL
	await queryInterface.sequelize.query(
		"ALTER TABLE processed_orders MODIFY COLUMN status ENUM('linked','failed','skipped','refunded','refund_failed') NOT NULL DEFAULT 'skipped'"
	);
};

export const down = async (queryInterface, Sequelize) => {
	await queryInterface.sequelize.query(
		"ALTER TABLE processed_orders MODIFY COLUMN status ENUM('linked','failed','skipped') NOT NULL DEFAULT 'skipped'"
	);
	await queryInterface.removeColumn('processed_orders', 'kursflow_refund_ids');
	await queryInterface.removeColumn('processed_orders', 'refunded_at');
};
