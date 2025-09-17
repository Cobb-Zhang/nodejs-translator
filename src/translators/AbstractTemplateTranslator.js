import fs from 'fs';
import path from 'path';

/**
 * 抽象模板翻译器基类 - 对应Java的AbstractTemplateTranslate
 */
export class AbstractTemplateTranslator {
    constructor(filePath) {
        this.filePath = filePath;
        this.validateFile();
    }

    /**
     * 验证文件是否存在
     */
    validateFile() {
        if (!this.filePath) {
            throw new Error('文件路径不能为空');
        }

        if (!fs.existsSync(this.filePath)) {
            throw new Error(`文件不存在: ${this.filePath}`);
        }
    }

    /**
     * 获取文件路径
     * @returns {string} 文件路径
     */
    getFilePath() {
        return this.filePath;
    }

    /**
     * 获取文件名
     * @returns {string} 文件名
     */
    getFileName() {
        return path.basename(this.filePath);
    }

    /**
     * 获取文件扩展名
     * @returns {string} 扩展名
     */
    getFileExtension() {
        return path.extname(this.filePath).toLowerCase();
    }

    /**
     * 获取文件大小
     * @returns {number} 文件大小（字节）
     */
    getFileSize() {
        const stats = fs.statSync(this.filePath);
        return stats.size;
    }

    /**
     * 抽象方法：提取中文文本
     * 子类必须实现此方法
     * @returns {Promise<string[]>} 中文文本数组
     */
    async matchChinese() {
        throw new Error('子类必须实现 matchChinese 方法');
    }

    /**
     * 抽象方法：翻译模板
     * 子类必须实现此方法
     * @param {string} targetPath 目标文件路径
     * @param {Array} translateData 翻译数据
     * @param {Object} options 翻译选项
     */
    async translateTemplate(targetPath, translateData, options = {}) {
        throw new Error('子类必须实现 translateTemplate 方法');
    }

    /**
     * 创建目标目录
     * @param {string} targetPath 目标文件路径
     */
    ensureTargetDirectory(targetPath) {
        const targetDir = path.dirname(targetPath);
        if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
        }
    }

    /**
     * 生成默认的目标文件路径
     * @param {string} suffix 后缀，如 '_translated'
     * @returns {string} 目标文件路径
     */
    generateTargetPath(suffix = '_translated') {
        const ext = this.getFileExtension();
        const baseName = path.basename(this.filePath, ext);
        const dir = path.dirname(this.filePath);
        return path.join(dir, `${baseName}${suffix}${ext}`);
    }
}