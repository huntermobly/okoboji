CREATE TABLE `admin_activity_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`entityType` varchar(48) NOT NULL,
	`entityId` varchar(80),
	`action` varchar(64) NOT NULL,
	`summary` varchar(255) NOT NULL,
	`detailsJson` json,
	`actorUserId` int,
	`actorName` varchar(160),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `admin_activity_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `coupons` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(48) NOT NULL,
	`description` varchar(255),
	`discountType` enum('percentage','fixed_inr') NOT NULL DEFAULT 'percentage',
	`discountValue` int NOT NULL,
	`minOrderInr` int NOT NULL DEFAULT 0,
	`maxDiscountInr` int,
	`maxUses` int,
	`usedCount` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`expiresAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `coupons_id` PRIMARY KEY(`id`),
	CONSTRAINT `coupons_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `inventory_transactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`sku` varchar(120),
	`productName` varchar(255) NOT NULL,
	`changeType` enum('restock','adjustment','order_deduction','order_release','csv_import','status_change') NOT NULL DEFAULT 'adjustment',
	`quantityDelta` int NOT NULL,
	`previousQty` int NOT NULL,
	`newQty` int NOT NULL,
	`previousStatus` varchar(32),
	`newStatus` varchar(32),
	`referenceId` varchar(80),
	`reason` text,
	`actorUserId` int,
	`actorName` varchar(160),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_transactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `order_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderId` int NOT NULL,
	`eventType` varchar(48) NOT NULL,
	`fromStatus` varchar(48),
	`toStatus` varchar(48),
	`note` text,
	`actorUserId` int,
	`actorName` varchar(160),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `order_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stock_alerts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`sku` varchar(120),
	`productName` varchar(255) NOT NULL,
	`alertType` enum('low_stock','out_of_stock','backorder') NOT NULL DEFAULT 'low_stock',
	`status` enum('open','acknowledged','resolved') NOT NULL DEFAULT 'open',
	`currentQty` int NOT NULL,
	`thresholdQty` int NOT NULL,
	`acknowledgedBy` varchar(160),
	`resolvedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `stock_alerts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `store_settings` (
	`settingKey` varchar(80) NOT NULL,
	`category` varchar(40) NOT NULL,
	`valueJson` json NOT NULL,
	`updatedBy` varchar(160),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `store_settings_settingKey` PRIMARY KEY(`settingKey`)
);
--> statement-breakpoint
ALTER TABLE `orders` ADD `discountInr` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `couponCode` varchar(64);--> statement-breakpoint
ALTER TABLE `orders` ADD `fulfillmentStatus` enum('unfulfilled','processing','packed','shipped','delivered','cancelled') DEFAULT 'unfulfilled' NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `trackingNumber` varchar(120);--> statement-breakpoint
ALTER TABLE `orders` ADD `carrier` varchar(80);--> statement-breakpoint
ALTER TABLE `orders` ADD `adminNotes` text;--> statement-breakpoint
ALTER TABLE `products` ADD `lengthCm` varchar(24);--> statement-breakpoint
ALTER TABLE `products` ADD `widthCm` varchar(24);--> statement-breakpoint
ALTER TABLE `products` ADD `heightCm` varchar(24);--> statement-breakpoint
ALTER TABLE `products` ADD `offerBlocksJson` json;--> statement-breakpoint
ALTER TABLE `products` ADD `costPriceInr` int;--> statement-breakpoint
ALTER TABLE `products` ADD `lowStockThreshold` int DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `reorderPoint` int DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `backordersAllowed` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `taxStatus` varchar(32) DEFAULT 'taxable' NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `warehouseLocation` varchar(120);--> statement-breakpoint
ALTER TABLE `products` ADD `supplierName` varchar(120);--> statement-breakpoint
ALTER TABLE `products` ADD `position` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `whatsappMessage` text;--> statement-breakpoint
ALTER TABLE `products` ADD `liveDemoText` varchar(120);--> statement-breakpoint
ALTER TABLE `products` ADD `liveDemoWhatsapp` varchar(40);--> statement-breakpoint
ALTER TABLE `products` ADD `liveDemoMessage` text;--> statement-breakpoint
ALTER TABLE `products` ADD `brandLogoUrl` varchar(300);--> statement-breakpoint
ALTER TABLE `products` ADD `merchantJsonLd` mediumtext;--> statement-breakpoint
ALTER TABLE `products` ADD `gmcCondition` varchar(32) DEFAULT 'new';--> statement-breakpoint
ALTER TABLE `quote_requests` ADD `quotedAmountInr` int;--> statement-breakpoint
ALTER TABLE `quote_requests` ADD `adminNotes` text;--> statement-breakpoint
ALTER TABLE `quote_requests` ADD `assignedTo` varchar(120);--> statement-breakpoint
ALTER TABLE `quote_requests` ADD `convertedOrderId` int;--> statement-breakpoint
CREATE INDEX `idx_audit_entity` ON `admin_activity_logs` (`entityType`,`entityId`);--> statement-breakpoint
CREATE INDEX `idx_audit_created` ON `admin_activity_logs` (`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_coupons_active` ON `coupons` (`active`);--> statement-breakpoint
CREATE INDEX `idx_inv_tx_product` ON `inventory_transactions` (`productId`);--> statement-breakpoint
CREATE INDEX `idx_inv_tx_created` ON `inventory_transactions` (`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_order_events_order` ON `order_events` (`orderId`);--> statement-breakpoint
CREATE INDEX `idx_stock_alerts_product` ON `stock_alerts` (`productId`);--> statement-breakpoint
CREATE INDEX `idx_stock_alerts_status` ON `stock_alerts` (`status`);--> statement-breakpoint
CREATE INDEX `idx_settings_category` ON `store_settings` (`category`);--> statement-breakpoint
CREATE INDEX `idx_orders_status` ON `orders` (`orderStatus`,`fulfillmentStatus`);--> statement-breakpoint
CREATE INDEX `idx_products_published_stock` ON `products` (`published`,`stockQty`);--> statement-breakpoint
CREATE INDEX `idx_quotes_status` ON `quote_requests` (`status`);