<?php
declare(strict_types=1);
namespace Ekwl;
/** User-authorized retirement of Slide 22. No caller-supplied SQL or table names. */
function slide22Tables(): array {
    // Children precede their parents; foreign-key enforcement stays enabled.
    return ['ekwl_rfd_fabrics_details_rows','ekwl_rfd_fabrics_details_reports',
        'ekwl_fabric_master_events','ekwl_fabric_master_aliases','ekwl_fabric_master_identities',
        'ekwl_rfd_fabric_color_mappings','ekwl_rfd_color_mappings',
        'ekwl_rfd_rows','ekwl_rfd_uploads','ekwl_rfd_booking_rows','ekwl_rfd_booking_uploads',
        'ekwl_rfd_daily_production_rows','ekwl_rfd_daily_production_uploads','ekwl_completed_fabric_rows'];
}
function slide22Existing(): array {
    $tables=slide22Tables();$marks=implode(',',array_fill(0,count($tables),'?'));
    return run("SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ($marks)",$tables)->fetchAll(\PDO::FETCH_COLUMN);
}
function retireSlide22(): void {
    $pdo=db();
    // One small, data-free receipt survives retirement. Recheck absence even after
    // a receipt exists so old installations cannot silently restore retired data.
    $receiptTable=(bool)run("SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ekwl_module_retirements'")->fetchColumn();
    if($receiptTable&&run("SELECT 1 FROM ekwl_module_retirements WHERE module='slide22'")->fetchColumn()&&!slide22Existing())return;
    if((int)run("SELECT GET_LOCK(CONCAT(DATABASE(),':retire-slide22'),20)")->fetchColumn()!==1)throw new ApiError('Module retirement in progress. Please retry.',503);
    try {
        $tables=slide22Tables();$marks=implode(',',array_fill(0,count($tables),'?'));
        // Never cascade into an unrelated module, even if a future schema adds a FK.
        $external=run("SELECT table_name FROM information_schema.key_column_usage WHERE referenced_table_schema=DATABASE() AND referenced_table_name IN ($marks) AND table_name NOT IN ($marks)",array_merge($tables,$tables))->fetchColumn();
        if($external)throw new ApiError('Module retirement needs schema review.',503);
        $pdo->exec("CREATE TABLE IF NOT EXISTS ekwl_module_retirements (module VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,retired_at DATETIME(6) NOT NULL,table_count INT UNSIGNED NOT NULL) ENGINE=InnoDB");
        foreach($tables as $table)$pdo->exec('DROP TABLE IF EXISTS '.ident($table));
        if(slide22Existing())throw new ApiError('Module retirement verification failed.',503);
        // These action namespaces belonged exclusively to Slide 22. Other audit
        // records, Order Bank, Fabrics & Cutting and operational data are untouched.
        run("DELETE FROM ekwl_audit_log WHERE action REGEXP '^(rfd[.]|booking[.]|dcs[.]|color-map[.]|fabric-master[.]|fabrics-details[.]|completedfabric[.])' OR target='completed_fabric_rows'");
        run("UPDATE ekwl_site_users SET permissions=JSON_REMOVE(permissions,'$.slide_22') WHERE JSON_VALID(permissions) AND JSON_CONTAINS_PATH(permissions,'one','$.slide_22')");
        run("INSERT INTO ekwl_module_retirements (module,retired_at,table_count) VALUES ('slide22',UTC_TIMESTAMP(6),?) ON DUPLICATE KEY UPDATE retired_at=VALUES(retired_at),table_count=VALUES(table_count)",[count($tables)]);
    } finally {run("SELECT RELEASE_LOCK(CONCAT(DATABASE(),':retire-slide22'))");}
}
