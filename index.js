#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { TranslateFactory } from './src/TranslateFactory.js';
import { AITranslateService } from './src/services/AITranslateService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const program = new Command();

program
    .name('report-translator')
    .description('AI-powered FineReport template translator')
    .version('1.0.0');

/**
 * 翻译命令
 */
program
    .command('translate')
    .description('翻译FineReport模板文件')
    .argument('<file>', '要翻译的模板文件路径')
    .option('-o, --output <path>', '输出文件路径')
    .option('-l, --language <lang>', '目标语言', 'English')
    .option('--no-glb', '跳过GLB文件翻译')
    .option('-c, --config <path>', '配置文件路径', './config.json')
    .option('--cache <path>', '翻译缓存文件路径')
    .action(async (file, options) => {
        const spinner = ora('初始化翻译器...').start();

        try {
            // 验证输入文件
            if (!fs.existsSync(file)) {
                spinner.fail(chalk.red(`文件不存在: ${file}`));
                process.exit(1);
            }

            // 检查文件格式
            if (!TranslateFactory.isSupportedFormat(file)) {
                spinner.fail(chalk.red(`不支持的文件格式: ${file}`));
                console.log(chalk.yellow('支持的格式: .cptx, .frmx, .vis, .cpt, .frm'));
                process.exit(1);
            }

            // 加载配置
            const config = await loadConfig(options.config);

            // 生成输出路径
            const outputPath = options.output || generateOutputPath(file, options.language);

            spinner.text = '创建翻译器...';

            // 创建翻译器
            const translator = TranslateFactory.createTemplateTranslator(file);

            spinner.text = '提取中文文本...';

            // 提取中文文本
            const chineseTexts = await translator.matchChinese();

            if (chineseTexts.length === 0) {
                spinner.succeed(chalk.green('未发现需要翻译的中文文本'));
                return;
            }

            console.log(chalk.blue(`\n发现 ${chineseTexts.length} 个中文文本:`));
            chineseTexts.slice(0, 10).forEach((text, index) => {
                console.log(chalk.gray(`  ${index + 1}. ${text}`));
            });
            if (chineseTexts.length > 10) {
                console.log(chalk.gray(`  ... 还有 ${chineseTexts.length - 10} 个文本`));
            }

            spinner.text = '初始化AI翻译服务...';

            // 初始化AI翻译服务
            const aiService = new AITranslateService(config.ai);

            // 加载翻译缓存
            let cachedTranslations = {};
            if (options.cache) {
                cachedTranslations = await aiService.loadTranslateCache(options.cache);
            }

            // 过滤已缓存的文本
            const uncachedTexts = chineseTexts.filter(text => !cachedTranslations[text]);

            spinner.stop();

            let translateData = [];

            // 使用缓存的翻译
            Object.keys(cachedTranslations).forEach(key => {
                if (chineseTexts.includes(key)) {
                    translateData.push({
                        key: key,
                        value: cachedTranslations[key]
                    });
                }
            });

            // AI翻译未缓存的文本
            if (uncachedTexts.length > 0) {
                console.log(chalk.blue(`\n需要AI翻译 ${uncachedTexts.length} 个新文本...`));
                const newTranslations = await aiService.batchTranslate(uncachedTexts, options.language);
                translateData.push(...newTranslations);

                // 保存到缓存
                if (options.cache) {
                    const allTranslations = [...translateData];
                    await aiService.saveTranslateCache(allTranslations, options.cache);
                }
            }

            // 验证翻译质量
            const qualityReport = aiService.validateTranslateQuality(translateData);
            console.log(chalk.blue('\n翻译质量报告:'));
            console.log(chalk.green(`  成功: ${qualityReport.successful}`));
            console.log(chalk.yellow(`  未改变: ${qualityReport.unchanged}`));
            console.log(chalk.red(`  失败: ${qualityReport.failed}`));

            if (qualityReport.issues.length > 0) {
                console.log(chalk.yellow('\n质量问题:'));
                qualityReport.issues.slice(0, 5).forEach(issue => {
                    console.log(chalk.gray(`  - ${issue}`));
                });
            }

            // 执行翻译
            const finalSpinner = ora('翻译文件中...').start();

            const translateOptions = {
                translateGlb: !options.noGlb
            };

            await translator.translateTemplate(outputPath, translateData, translateOptions);

            finalSpinner.succeed(chalk.green(`翻译完成！输出文件: ${outputPath}`));

            // 显示统计信息
            console.log(chalk.blue('\n翻译统计:'));
            console.log(chalk.gray(`  源文件: ${file}`));
            console.log(chalk.gray(`  目标文件: ${outputPath}`));
            console.log(chalk.gray(`  文件类型: ${TranslateFactory.getFileTypeDescription(file)}`));
            console.log(chalk.gray(`  目标语言: ${options.language}`));
            console.log(chalk.gray(`  翻译文本数: ${translateData.length}`));

        } catch (error) {
            spinner.fail(chalk.red(`翻译失败: ${error.message}`));
            console.error(error);
            process.exit(1);
        }
    });

/**
 * 分析命令
 */
program
    .command('analyze')
    .description('分析模板文件中的中文文本')
    .argument('<file>', '要分析的模板文件路径')
    .option('-o, --output <path>', '输出分析结果到文件')
    .action(async (file, options) => {
        const spinner = ora('分析文件...').start();

        try {
            if (!fs.existsSync(file)) {
                spinner.fail(chalk.red(`文件不存在: ${file}`));
                process.exit(1);
            }

            if (!TranslateFactory.isSupportedFormat(file)) {
                spinner.fail(chalk.red(`不支持的文件格式: ${file}`));
                process.exit(1);
            }

            const translator = TranslateFactory.createTemplateTranslator(file);
            const chineseTexts = await translator.matchChinese();

            spinner.succeed(chalk.green(`分析完成！发现 ${chineseTexts.length} 个中文文本`));

            // 显示分析结果
            console.log(chalk.blue('\n中文文本列表:'));
            chineseTexts.forEach((text, index) => {
                console.log(chalk.gray(`  ${index + 1}. ${text}`));
            });

            // 保存到文件
            if (options.output) {
                const analysisResult = {
                    file: file,
                    fileType: TranslateFactory.getFileTypeDescription(file),
                    totalCount: chineseTexts.length,
                    chineseTexts: chineseTexts,
                    analyzedAt: new Date().toISOString()
                };

                await fs.promises.writeFile(
                    options.output,
                    JSON.stringify(analysisResult, null, 2),
                    'utf8'
                );

                console.log(chalk.green(`\n分析结果已保存到: ${options.output}`));
            }

        } catch (error) {
            spinner.fail(chalk.red(`分析失败: ${error.message}`));
            console.error(error);
            process.exit(1);
        }
    });

/**
 * 配置命令
 */
program
    .command('config')
    .description('配置AI翻译服务')
    .option('-p, --provider <provider>', 'AI提供商 (openai)', 'openai')
    .option('-k, --api-key <key>', 'API密钥')
    .option('-u, --base-url <url>', 'API基础URL')
    .option('-m, --model <model>', '模型名称', 'gpt-3.5-turbo')
    .action(async (options) => {
        try {
            const configPath = './config.json';
            let config = {};

            // 加载现有配置
            if (fs.existsSync(configPath)) {
                const content = await fs.promises.readFile(configPath, 'utf8');
                config = JSON.parse(content);
            }

            // 更新配置
            config.ai = config.ai || {};
            if (options.provider) config.ai.provider = options.provider;
            if (options.apiKey) config.ai.apiKey = options.apiKey;
            if (options.baseUrl) config.ai.baseURL = options.baseUrl;
            if (options.model) config.ai.model = options.model;

            // 保存配置
            await fs.promises.writeFile(configPath, JSON.stringify(config, null, 2), 'utf8');

            console.log(chalk.green(`配置已保存到: ${configPath}`));
            console.log(chalk.blue('当前配置:'));
            console.log(chalk.gray(JSON.stringify(config, null, 2)));

        } catch (error) {
            console.error(chalk.red(`配置失败: ${error.message}`));
            process.exit(1);
        }
    });

/**
 * 加载配置文件
 */
async function loadConfig(configPath) {
    const defaultConfig = {
        ai: {
            provider: 'openai',
            apiKey: process.env.OPENAI_API_KEY,
            baseURL: process.env.OPENAI_BASE_URL,
            model: 'gpt-3.5-turbo',
            batchSize: 20,
            delayMs: 1000
        }
    };

    try {
        if (fs.existsSync(configPath)) {
            const content = await fs.promises.readFile(configPath, 'utf8');
            const userConfig = JSON.parse(content);
            return { ...defaultConfig, ...userConfig };
        }
    } catch (error) {
        console.warn(chalk.yellow(`配置文件加载失败，使用默认配置: ${error.message}`));
    }

    return defaultConfig;
}

/**
 * 生成输出文件路径
 */
function generateOutputPath(inputPath, language) {
    const ext = path.extname(inputPath);
    const baseName = path.basename(inputPath, ext);
    const dir = path.dirname(inputPath);

    const langSuffix = language.toLowerCase().replace(/[^a-z0-9]/g, '');
    return path.join(dir, `${baseName}_${langSuffix}${ext}`);
}

// 解析命令行参数
program.parse();