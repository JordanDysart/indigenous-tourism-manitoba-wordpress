<?php
/**
 * Featured News & Updates Block — Server-Side Render Template.
 *
 * Renders a responsive grid of curated or recent news and newsletter posts
 * (default 3 cards side-by-side on desktop) with customizable section header
 * and unfiltered "View All Updates" link.
 *
 * Variables available:
 *   $attributes  array    Block attributes.
 *   $content     string   Inner block HTML (unused).
 *   $block       WP_Block The block instance.
 *
 * @package kiwatinook
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$eyebrow                = isset( $attributes['eyebrow'] ) ? trim( (string) $attributes['eyebrow'] ) : '';
$title                  = isset( $attributes['title'] ) ? trim( (string) $attributes['title'] ) : 'Featured News & Updates';
$subtitle               = isset( $attributes['subtitle'] ) ? trim( (string) $attributes['subtitle'] ) : '';
$show_view_all          = isset( $attributes['showViewAll'] ) ? (bool) $attributes['showViewAll'] : true;
$view_all_text          = isset( $attributes['viewAllText'] ) && '' !== trim( (string) $attributes['viewAllText'] ) ? trim( (string) $attributes['viewAllText'] ) : __( 'View All Updates', 'kiwatinook' );
$raw_view_all_url       = isset( $attributes['viewAllUrl'] ) ? trim( (string) $attributes['viewAllUrl'] ) : '';
$selection_mode         = isset( $attributes['selectionMode'] ) ? (string) $attributes['selectionMode'] : 'manual';
$manual_post_ids        = isset( $attributes['manualPostIds'] ) && is_array( $attributes['manualPostIds'] )
	? array_values( array_unique( array_filter( array_map( 'absint', $attributes['manualPostIds'] ) ) ) )
	: array();
$selected_category_slug = isset( $attributes['selectedCategorySlug'] ) ? sanitize_title( (string) $attributes['selectedCategorySlug'] ) : '';
$number_of_posts        = isset( $attributes['numberOfPosts'] ) ? max( 1, min( 9, (int) $attributes['numberOfPosts'] ) ) : 3;
$order_by               = isset( $attributes['orderBy'] ) ? (string) $attributes['orderBy'] : 'date';
$order                  = isset( $attributes['order'] ) ? strtoupper( (string) $attributes['order'] ) : 'DESC';
$columns                = isset( $attributes['columns'] ) ? max( 1, min( 4, (int) $attributes['columns'] ) ) : 3;
$show_image             = isset( $attributes['showImage'] ) ? (bool) $attributes['showImage'] : true;
$show_category          = isset( $attributes['showCategory'] ) ? (bool) $attributes['showCategory'] : true;
$show_date              = isset( $attributes['showDate'] ) ? (bool) $attributes['showDate'] : true;
$show_excerpt           = isset( $attributes['showExcerpt'] ) ? (bool) $attributes['showExcerpt'] : true;
$read_more_text         = isset( $attributes['readMoreText'] ) && '' !== trim( (string) $attributes['readMoreText'] ) ? trim( (string) $attributes['readMoreText'] ) : __( 'Read more', 'kiwatinook' );
$background_color       = isset( $attributes['backgroundColor'] ) ? (string) $attributes['backgroundColor'] : 'off-white';

if ( ! in_array( $background_color, array( 'off-white', 'white', 'transparent' ), true ) ) {
	$background_color = 'off-white';
}

// Resolve "View All" destination (defaults to unfiltered Updates / Posts page)
$posts_page_id = (int) get_option( 'page_for_posts' );
$default_url   = $posts_page_id ? get_permalink( $posts_page_id ) : home_url( '/updates/' );
$view_all_url  = '' !== $raw_view_all_url ? $raw_view_all_url : $default_url;

// 1. Build WP_Query Arguments
$updates_query = null;

if ( 'manual' === $selection_mode ) {
	if ( ! empty( $manual_post_ids ) ) {
		$updates_query = new WP_Query(
			array(
				'post_type'           => 'post',
				'post_status'         => 'publish',
				'post__in'            => $manual_post_ids,
				'orderby'             => 'post__in',
				'posts_per_page'      => count( $manual_post_ids ),
				'ignore_sticky_posts' => true,
				'no_found_rows'       => true,
			)
		);
	}
} else {
	$query_args = array(
		'post_type'           => 'post',
		'post_status'         => 'publish',
		'posts_per_page'      => $number_of_posts,
		'orderby'             => in_array( $order_by, array( 'date', 'title', 'rand' ), true ) ? $order_by : 'date',
		'order'               => in_array( $order, array( 'ASC', 'DESC' ), true ) ? $order : 'DESC',
		'ignore_sticky_posts' => true,
		'no_found_rows'       => true,
	);

	if ( '' !== $selected_category_slug && 'all' !== $selected_category_slug ) {
		$query_args['category_name'] = $selected_category_slug;
	}

	$updates_query = new WP_Query( $query_args );
}

$has_posts = ( $updates_query instanceof WP_Query ) && $updates_query->have_posts();

// Never render an empty container to public visitors; show a subtle note only to editors.
if ( ! $has_posts && ! current_user_can( 'edit_posts' ) ) {
	return;
}

$heading_id = wp_unique_id( 'featured-updates-heading-' );
$extra_attrs = array(
	'class' => sprintf(
		'featured-updates-block bg-%s',
		sanitize_html_class( $background_color )
	),
);

if ( '' !== $title ) {
	$extra_attrs['aria-labelledby'] = $heading_id;
} else {
	$extra_attrs['aria-label'] = __( 'Featured News and Updates', 'kiwatinook' );
}

$wrapper_attributes = get_block_wrapper_attributes( $extra_attrs );
$default_cat_id     = (int) get_option( 'default_category' );
?>

<section <?php echo $wrapper_attributes; ?>>
	<div class="featured-updates-container">

		<?php if ( '' !== $eyebrow || '' !== $title || '' !== $subtitle || ( $show_view_all && '' !== $view_all_url ) ) : ?>
			<div class="featured-updates-header">
				<div class="featured-updates-header-text">
					<?php if ( '' !== $eyebrow ) : ?>
						<span class="featured-updates-eyebrow"><?php echo esc_html( $eyebrow ); ?></span>
					<?php endif; ?>
					<?php if ( '' !== $title ) : ?>
						<h2 id="<?php echo esc_attr( $heading_id ); ?>" class="featured-updates-title"><?php echo esc_html( $title ); ?></h2>
					<?php endif; ?>
					<?php if ( '' !== $subtitle ) : ?>
						<p class="featured-updates-subtitle"><?php echo esc_html( $subtitle ); ?></p>
					<?php endif; ?>
				</div>

				<?php if ( $show_view_all && '' !== $view_all_url ) : ?>
					<div class="featured-updates-view-all">
						<a href="<?php echo esc_url( $view_all_url ); ?>" class="view-all-link">
							<span><?php echo esc_html( $view_all_text ); ?></span>
							<svg class="view-all-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
								<polyline points="9 18 15 12 9 6"></polyline>
							</svg>
						</a>
					</div>
				<?php endif; ?>
			</div>
		<?php endif; ?>

		<?php if ( $has_posts ) : ?>
			<div class="featured-updates-grid grid-cols-<?php echo esc_attr( $columns ); ?>">
				<?php
				while ( $updates_query->have_posts() ) :
					$updates_query->the_post();
					$post_id      = get_the_ID();
					$post_title   = get_the_title();
					$post_link    = get_permalink();
					$post_date    = get_the_date( 'F j, Y' );
					$post_date_c  = get_the_date( 'c' );
					$raw_excerpt  = get_the_excerpt();
					$post_excerpt = wp_trim_words( wp_strip_all_tags( $raw_excerpt ), 24, '&hellip;' );

					// Resolve non-default categories where available
					$categories   = get_the_category( $post_id );
					$display_cats = array();
					if ( ! empty( $categories ) && ! is_wp_error( $categories ) ) {
						$non_default  = array_values(
							array_filter(
								$categories,
								function ( $cat ) use ( $default_cat_id ) {
									return (int) $cat->term_id !== $default_cat_id;
								}
							)
						);
						$display_cats = ! empty( $non_default ) ? $non_default : $categories;
					}

					// Resolve featured image
					$has_thumb = has_post_thumbnail( $post_id );
					$thumb_url = $has_thumb ? get_the_post_thumbnail_url( $post_id, 'medium_large' ) : '';
					$thumb_id  = $has_thumb ? (int) get_post_thumbnail_id( $post_id ) : 0;
					$thumb_alt = $thumb_id ? trim( (string) get_post_meta( $thumb_id, '_wp_attachment_image_alt', true ) ) : '';
					if ( '' === $thumb_alt ) {
						$thumb_alt = $post_title;
					}
					?>
					<article class="itm-post-card featured-update-card" id="featured-update-card-<?php echo esc_attr( $post_id ); ?>">
						<?php if ( $show_image ) : ?>
							<a href="<?php echo esc_url( $post_link ); ?>" class="featured-update-card__media-link" aria-label="<?php echo esc_attr( $post_title ); ?>">
								<?php if ( $thumb_url ) : ?>
									<div class="itm-post-card__media featured-update-card__media">
										<img
											src="<?php echo esc_url( $thumb_url ); ?>"
											alt="<?php echo esc_attr( $thumb_alt ); ?>"
											loading="lazy"
											decoding="async"
										/>
									</div>
								<?php else : ?>
									<div class="itm-post-card__placeholder-media featured-update-card__placeholder-media" aria-hidden="true">
										<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">
											<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"></path>
											<path d="M18 14h-8"></path>
											<path d="M15 18h-5"></path>
											<path d="M10 6h8v4h-8V6Z"></path>
										</svg>
									</div>
								<?php endif; ?>
							</a>
						<?php endif; ?>

						<div class="itm-post-card__body featured-update-card__body">
							<?php if ( ( $show_category && ! empty( $display_cats ) ) || $show_date ) : ?>
								<div class="itm-post-card__meta featured-update-card__meta">
									<?php if ( $show_category && ! empty( $display_cats ) ) : ?>
										<div class="featured-update-card__categories">
											<?php foreach ( $display_cats as $cat ) : ?>
												<a href="<?php echo esc_url( get_category_link( $cat->term_id ) ); ?>" class="itm-post-card__category" rel="tag">
													<?php echo esc_html( $cat->name ); ?>
												</a>
											<?php endforeach; ?>
										</div>
									<?php endif; ?>

									<?php if ( $show_date ) : ?>
										<time class="itm-post-card__date featured-update-card__date" datetime="<?php echo esc_attr( $post_date_c ); ?>">
											<?php echo esc_html( $post_date ); ?>
										</time>
									<?php endif; ?>
								</div>
							<?php endif; ?>

							<h3 class="itm-post-card__title featured-update-card__title">
								<a href="<?php echo esc_url( $post_link ); ?>">
									<?php echo esc_html( $post_title ); ?>
								</a>
							</h3>

							<?php if ( $show_excerpt && '' !== $post_excerpt ) : ?>
								<p class="itm-post-card__excerpt featured-update-card__excerpt">
									<?php echo esc_html( $post_excerpt ); ?>
								</p>
							<?php endif; ?>

							<div class="itm-post-card__footer featured-update-card__footer">
								<a href="<?php echo esc_url( $post_link ); ?>" class="featured-update-card__read-more">
									<span><?php echo esc_html( $read_more_text ); ?></span>
									<span class="screen-reader-text">
										<?php
										/* translators: %s: Post title */
										printf( esc_html__( ': %s', 'kiwatinook' ), esc_html( $post_title ) );
										?>
									</span>
								</a>
							</div>
						</div>
					</article>
				<?php endwhile; ?>
				<?php wp_reset_postdata(); ?>
			</div>
		<?php else : ?>
			<div class="featured-updates-empty">
				<p>
					<?php
					if ( 'manual' === $selection_mode && empty( $manual_post_ids ) ) {
						esc_html_e( 'Editor notice: Select news or newsletter posts in the Featured News & Updates block settings to display cards here.', 'kiwatinook' );
					} else {
						esc_html_e( 'Editor notice: No published posts match the selected Featured News & Updates criteria.', 'kiwatinook' );
					}
					?>
				</p>
			</div>
		<?php endif; ?>

	</div>
</section>
