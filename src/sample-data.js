// 由 data/sample.json 生成的本地样例模块，避免浏览器 file:// 下 fetch 限制。
// 修改样例后运行：node scripts/sync-sample.mjs

export const SAMPLE_DATA = {
  "app": "version-migration-graph",
  "version": 1,
  "name": "电商库迁移样例",
  "mainLine": ["v1", "v11", "v12", "v20", "v21", "v30", "v31"],
  "versions": [
    { "id": "v1", "label": "v1.0.0", "seq": 10, "note": "首个数据版本：初始化用户与订单核心表" },
    { "id": "v11", "label": "v1.1.0", "seq": 11, "note": "为用户表新增索引，优化登录查询" },
    { "id": "v12", "label": "v1.2.0", "seq": 12, "note": "用户名字段重命名，发布前的稳定基线" },
    { "id": "v20", "label": "v2.0.0", "seq": 20, "note": "Schema v2 主线：订单与账户模型重构" },
    { "id": "v20h", "label": "v2.0.1-hotfix", "seq": 21, "note": "热修复分支版本：回填手机号加密字段" },
    { "id": "v21", "label": "v2.1.0", "seq": 22, "note": "新增审计日志与权限字段，断点前最后可达版本" },
    { "id": "v30", "label": "v3.0.0", "seq": 30, "note": "大版本重构目标：分库分表；缺少接入脚本" },
    { "id": "v31", "label": "v3.1.0", "seq": 31, "note": "v3 补丁：审计表分区（位于断点另一侧）" }
  ],
  "scripts": [
    { "id": "u01", "name": "001_init_core.sql", "from": "v1", "to": "v11", "kind": "upgrade", "note": "初始化核心表结构" },
    { "id": "u02", "name": "002_add_user_index.sql", "from": "v11", "to": "v12", "kind": "upgrade", "note": "新增用户名与手机号索引" },
    { "id": "u03", "name": "003_rename_username.sql", "from": "v12", "to": "v20", "kind": "upgrade", "note": "主线升级：用户名字段重命名为 account_name" },
    { "id": "u03h", "name": "003_hotfix_backport.sql", "from": "v12", "to": "v20h", "kind": "upgrade", "note": "热修复分支：回填加密手机号" },
    { "id": "u04", "name": "004_upgrade_schema_v2.sql", "from": "v20", "to": "v21", "kind": "upgrade", "note": "主线升级：审计与权限字段" },
    { "id": "u04h", "name": "004_hotfix_merge.sql", "from": "v20h", "to": "v21", "kind": "upgrade", "note": "热修复汇合：合并回主线 v2.1.0" },
    { "id": "u06", "name": "006_v3_1_audit_partition.sql", "from": "v30", "to": "v31", "kind": "upgrade", "note": "v3 岛内补丁：审计表分区" },
    { "id": "r01", "name": "001_rollback_core.sql", "from": "v11", "to": "v1", "kind": "rollback", "note": "回滚 v1.1.0 索引变更" },
    { "id": "r02", "name": "002_rollback_index.sql", "from": "v12", "to": "v11", "kind": "rollback", "note": "回滚索引脚本" },
    { "id": "r03", "name": "003_rollback_rename.sql", "from": "v20", "to": "v12", "kind": "rollback", "note": "回滚字段重命名" },
    { "id": "r03h", "name": "003_hotfix_rollback.sql", "from": "v20h", "to": "v12", "kind": "rollback", "note": "回滚热修复分支变更" },
    { "id": "r04", "name": "004_rollback_schema_v2.sql", "from": "v21", "to": "v20", "kind": "rollback", "note": "回滚 Schema v2 主线" },
    { "id": "r04h", "name": "004_hotfix_rollback.sql", "from": "v21", "to": "v20h", "kind": "rollback", "note": "回滚热修复汇合" }
  ]
};

export default SAMPLE_DATA;
