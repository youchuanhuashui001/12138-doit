import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';

// 允许语法高亮所需的 className 保留，同时拦截不安全 HTML
const sanitizeSchema = {
	...defaultSchema,
	attributes: {
		...defaultSchema.attributes,
		code: [...(defaultSchema.attributes?.code || []), ['className']],
		span: [...(defaultSchema.attributes?.span || []), ['className']],
		pre: [...(defaultSchema.attributes?.pre || []), ['className']]
	}
};

function isSvgUrl(url) {
	return typeof url === 'string' && /\.svg(?:$|\?)/i.test(url);
}

/**
 * 安全渲染 Markdown 正文，支持 GFM 表格/列表、代码语法高亮及点击图片放大
 */
export default function MarkdownView({ content, onOpenImage }) {
	if (!content || !content.trim()) {
		return null;
	}

	return (
		<div className="markdown-body">
			<ReactMarkdown
				remarkPlugins={[remarkGfm]}
				rehypePlugins={[
					[rehypeSanitize, sanitizeSchema],
					[rehypeHighlight, { detect: true, ignoreMissing: true }]
				]}
				components={{
					a: ({ node: _node, ...props }) => (
						<a {...props} target="_blank" rel="noreferrer" />
					),
					img: ({ node: _node, src, alt, ...props }) => {
						const vector = isSvgUrl(src);
						return (
							<button
								type="button"
								className={`md-img-btn ${vector ? 'is-vector' : ''}`}
								title="点击查看大图"
								onClick={() =>
									onOpenImage?.([{ url: src, name: alt || '描述图片' }], 0)
								}
								aria-label={`放大查看图片：${alt || '描述图片'}`}
							>
								<img
									{...props}
									className={vector ? 'is-vector' : undefined}
									src={src}
									alt={alt || '描述图片'}
									loading="lazy"
								/>
								<span className="md-img-zoom">查看大图</span>
							</button>
						);
					}
				}}
			>
				{content}
			</ReactMarkdown>
		</div>
	);
}
