-- Completed Fabric Database: preserves all ten CSV cells as source text.
SET NAMES utf8mb4;
CREATE TABLE IF NOT EXISTS `ekwl_completed_fabric_rows` (
  `id` BIGINT AUTO_INCREMENT NOT NULL,
  `uploaded_by` VARCHAR(36) NULL,
  `uploaded_at` DATETIME(6) NULL,
  `batch_id` VARCHAR(36) NOT NULL,
  `source_row_no` BIGINT NOT NULL,
  `file_name` TEXT NOT NULL,
  `is_active` TINYINT(1) NULL,
  `EWO` TEXT NOT NULL,
  `Color` TEXT NOT NULL,
  `Order Qty (PCS)` TEXT NOT NULL,
  `Body Booking KG` TEXT NOT NULL,
  `Body Receive KG` TEXT NOT NULL,
  `Balance KG` TEXT NOT NULL,
  `Receive %` TEXT NOT NULL,
  `Status` TEXT NOT NULL,
  `Matching Type` TEXT NOT NULL,
  `EWO Status` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_batch_row` (`batch_id`,`source_row_no`),
  KEY `ix_active_row` (`is_active`,`source_row_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
