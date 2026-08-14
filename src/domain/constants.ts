/**
 * domain 层共享常量（跨端复用，无平台依赖）。
 */

/**
 * 同步缝 device_id（STORAGE-DESIGN §2.2 / §7）。
 * 阶段3 接 BaaS 时改为「每设备一次性生成并持久化的随机标识」；
 * MVP 单设备本地优先，取固定值即可，先把字段占住不破 schema。
 */
export const DEVICE_ID = 'web-local';

/** OPFS 附件目录（STORAGE-DESIGN §3.1：health-vault/<vaultId>/attachments/<id>.enc）。 */
export const ATTACHMENT_DIR = 'health-vault/local/attachments';
