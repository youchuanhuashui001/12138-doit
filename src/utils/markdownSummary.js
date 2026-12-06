/**
 * 将 Markdown 文本转换为适合卡片 2-3 行展示的纯文本简要说明
 */
export function extractPlainSummary(markdownText) {
	if (!markdownText || typeof markdownText !== 'string') {
		return '';
	}
	return markdownText
		.replace(/```[\s\S]*?```/g, ' [代码片段] ')
		.replace(/`([^`]+)`/g, '$1')
		.replace(/!\[([^\]]*)\]\([^)]+\)/g, (_, alt) => (alt ? `[图片: ${alt}]` : '[图片]'))
		.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
		.replace(/^#{1,6}\s+/gm, '')
		.replace(/^[>\-*+]\s+/gm, '')
		.replace(/^\d+\.\s+/gm, '')
		.replace(/[*_~]+/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}
