import { useEffect } from 'react';

function isSvgUrl(url) {
	return typeof url === 'string' && /\.svg(?:$|\?)/i.test(url);
}

/**
 * 图片高清灯箱组件，支持多图切换、SVG 适配与键盘控制
 */
export default function Lightbox({ images, index, onClose, onChangeIndex }) {
	useEffect(() => {
		if (!images || images.length === 0) {
			return undefined;
		}
		function handleKeyDown(e) {
			if (e.key === 'Escape') {
				onClose();
			} else if (e.key === 'ArrowLeft' && images.length > 1) {
				onChangeIndex((index - 1 + images.length) % images.length);
			} else if (e.key === 'ArrowRight' && images.length > 1) {
				onChangeIndex((index + 1) % images.length);
			}
		}
		window.addEventListener('keydown', handleKeyDown);
		return () => window.removeEventListener('keydown', handleKeyDown);
	}, [images, index, onClose, onChangeIndex]);

	if (!images || images.length === 0) {
		return null;
	}

	const current = images[index] || images[0];
	const vector = isSvgUrl(current.url);

	return (
		<div
			className="lightbox-backdrop"
			onClick={onClose}
			role="dialog"
			aria-modal="true"
			aria-label="图片预览"
		>
			<div className="lightbox-toolbar" onClick={(e) => e.stopPropagation()}>
				<span>
					{current.name || '任务图片'} ({index + 1} / {images.length})
				</span>
				<div style={{ display: 'flex', gap: '8px' }}>
					{images.length > 1 && (
						<>
							<button
								type="button"
								className="lightbox-btn"
								onClick={() =>
									onChangeIndex((index - 1 + images.length) % images.length)
								}
							>
								上一张
							</button>
							<button
								type="button"
								className="lightbox-btn"
								onClick={() => onChangeIndex((index + 1) % images.length)}
							>
								下一张
							</button>
						</>
					)}
					<button type="button" className="lightbox-btn" onClick={onClose}>
						关闭
					</button>
				</div>
			</div>
			<div className="lightbox-stage" onClick={(e) => e.stopPropagation()}>
				<img
					className={`lightbox-img ${vector ? 'is-vector' : ''}`}
					src={current.url}
					alt={current.name || '任务图片预览'}
				/>
			</div>
		</div>
	);
}
