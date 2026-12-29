CREATE TABLE `cart_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`productId` int NOT NULL,
	`variantKey` varchar(80) NOT NULL DEFAULT 'standard',
	`quantity` int NOT NULL DEFAULT 1,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `cart_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_cart_user_product_variant` UNIQUE(`userId`,`productId`,`variantKey`)
);
--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderId` int NOT NULL,
	`productId` int NOT NULL,
	`productName` varchar(255) NOT NULL,
	`sku` varchar(120),
	`variantKey` varchar(80) NOT NULL DEFAULT 'standard',
	`unitPriceInr` int NOT NULL,
	`quantity` int NOT NULL,
	`lineTotalInr` int NOT NULL,
	CONSTRAINT `order_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderNumber` varchar(48) NOT NULL,
	`idempotencyKey` varchar(128) NOT NULL,
	`userId` int,
	`customerName` varchar(160) NOT NULL,
	`customerEmail` varchar(255),
	`customerPhone` varchar(40),
	`companyName` varchar(160),
	`deliveryCity` varchar(120),
	`deliveryAddress` text,
	`subtotalInr` int NOT NULL,
	`taxInr` int NOT NULL DEFAULT 0,
	`totalInr` int NOT NULL,
	`paymentStatus` enum('sandbox_confirmed','sandbox_pending','sandbox_cancelled','sandbox_failed') NOT NULL DEFAULT 'sandbox_pending',
	`orderStatus` enum('confirmed','pending_payment','cancelled','failed') NOT NULL DEFAULT 'pending_payment',
	`isSandbox` boolean NOT NULL DEFAULT true,
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `orders_orderNumber_unique` UNIQUE(`orderNumber`),
	CONSTRAINT `orders_idempotencyKey_unique` UNIQUE(`idempotencyKey`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` int AUTO_INCREMENT NOT NULL,
	`wpId` int NOT NULL,
	`slug` varchar(220) NOT NULL,
	`sku` varchar(120),
	`name` varchar(255) NOT NULL,
	`modelName` varchar(180),
	`brand` varchar(100) NOT NULL DEFAULT 'Okoboji',
	`primaryProcess` varchar(64) NOT NULL,
	`categoryPath` varchar(255) NOT NULL,
	`categorySlug` varchar(120) NOT NULL,
	`subCategory` varchar(120),
	`jobTags` json NOT NULL,
	`driveType` varchar(48),
	`workingWidthMm` int,
	`maxThickness` varchar(64),
	`sheetSize` varchar(64),
	`weightKg` varchar(48),
	`footprintMm` varchar(120),
	`powerSpec` varchar(120),
	`speedSpec` varchar(120),
	`shortDescription` text,
	`description` mediumtext,
	`specsJson` json NOT NULL,
	`keyFeaturesJson` json NOT NULL,
	`faqsJson` json NOT NULL,
	`regularPriceInr` int,
	`salePriceInr` int,
	`inStock` boolean NOT NULL DEFAULT true,
	`stockStatus` enum('in_stock','backorder','quote_only','unavailable') NOT NULL DEFAULT 'in_stock',
	`stockQty` int NOT NULL DEFAULT 1,
	`imagesJson` json NOT NULL,
	`videoUrl` varchar(300),
	`upsellSkusJson` json NOT NULL,
	`crossSellSkusJson` json NOT NULL,
	`whatsappNumber` varchar(40),
	`showroomText` varchar(120),
	`showroomUrl` varchar(300),
	`seoTitle` varchar(255),
	`seoDescription` text,
	`searchKeywords` text,
	`published` boolean NOT NULL DEFAULT true,
	`featured` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `products_wpId_unique` UNIQUE(`wpId`),
	CONSTRAINT `products_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `quote_draft_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`productId` int,
	`customModelName` varchar(255),
	`quantity` int NOT NULL DEFAULT 1,
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `quote_draft_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quote_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`referenceNumber` varchar(48) NOT NULL,
	`idempotencyKey` varchar(128) NOT NULL,
	`userId` int,
	`requestType` enum('quote','sourcing','availability') NOT NULL DEFAULT 'quote',
	`status` enum('submitted','reviewing','quoted','closed') NOT NULL DEFAULT 'submitted',
	`customerName` varchar(160) NOT NULL,
	`customerPhone` varchar(40),
	`customerEmail` varchar(255),
	`companyName` varchar(160),
	`deliveryLocation` varchar(160),
	`workingWidthReq` varchar(120),
	`jobDescription` text,
	`photoConsentGranted` boolean NOT NULL DEFAULT false,
	`photoSummary` text,
	`itemsJson` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `quote_requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `quote_requests_referenceNumber_unique` UNIQUE(`referenceNumber`),
	CONSTRAINT `quote_requests_idempotencyKey_unique` UNIQUE(`idempotencyKey`)
);
--> statement-breakpoint
CREATE TABLE `saved_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`productId` int NOT NULL,
	`variantKey` varchar(80) NOT NULL DEFAULT 'standard',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `saved_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_saved_user_product_variant` UNIQUE(`userId`,`productId`,`variantKey`)
);
--> statement-breakpoint
CREATE TABLE `user_sync_state` (
	`userId` int NOT NULL,
	`savedRevision` int NOT NULL DEFAULT 1,
	`cartRevision` int NOT NULL DEFAULT 1,
	`quoteDraftRevision` int NOT NULL DEFAULT 1,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `user_sync_state_userId` PRIMARY KEY(`userId`)
);
--> statement-breakpoint
CREATE INDEX `idx_cart_user` ON `cart_items` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_order_items_order` ON `order_items` (`orderId`);--> statement-breakpoint
CREATE INDEX `idx_orders_user` ON `orders` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_products_process` ON `products` (`primaryProcess`);--> statement-breakpoint
CREATE INDEX `idx_products_category_slug` ON `products` (`categorySlug`);--> statement-breakpoint
CREATE INDEX `idx_products_drive_type` ON `products` (`driveType`);--> statement-breakpoint
CREATE INDEX `idx_products_stock_status` ON `products` (`stockStatus`);--> statement-breakpoint
CREATE INDEX `idx_quote_drafts_user` ON `quote_draft_items` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_quotes_user` ON `quote_requests` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_saved_user` ON `saved_items` (`userId`);