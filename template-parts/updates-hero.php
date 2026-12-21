<?php
/**
 * Shared header banner template part for Updates index and Category archives.
 *
 * Expects $args:
 * - badge               (string) Eyebrow label above the heading.
 * - title               (string) Main H1 heading text.
 * - description         (string) Subtitle or category description.
 * - description_is_html (bool)   Whether description contains allowed HTML (default false).
 *
 * @package kiwatinook
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$args = wp_parse_args(
	isset( $args ) && is_array( $args ) ? $args : array(),
	array(
		'badge'               => '',
		'title'               => '',
		'description'         => '',
		'description_is_html' => false,
	)
);

$banner = function_exists( 'kiwatinook_get_updates_banner_data' )
	? kiwatinook_get_updates_banner_data()
	: array(
		'attachment_id' => 0,
		'has_image'     => false,
		'image_url'     => '',
		'image_alt'     => '',
		'width'         => 0,
		'height'        => 0,
	);

$has_image  = ! empty( $banner['has_image'] ) && ! empty( $banner['image_url'] );
$hero_class = $has_image ? 'updates-hero updates-hero--has-image' : 'updates-hero updates-hero--fallback';
$width      = isset( $banner['width'] ) ? absint( $banner['width'] ) : 0;
$height     = isset( $banner['height'] ) ? absint( $banner['height'] ) : 0;
?>

<header class="<?php echo esc_attr( $hero_class ); ?>" role="banner">
	<?php if ( $has_image ) : ?>
		<div class="updates-hero__media" aria-hidden="true">
			<img
				src="<?php echo esc_url( $banner['image_url'] ); ?>"
				alt=""
				class="updates-hero__img"
				loading="eager"
				decoding="async"
				fetchpriority="high"
				<?php if ( $width > 0 && $height > 0 ) : ?>
					width="<?php echo esc_attr( (string) $width ); ?>"
					height="<?php echo esc_attr( (string) $height ); ?>"
				<?php endif; ?>
			/>
		</div>
	<?php endif; ?>
	<div class="updates-hero__overlay" aria-hidden="true"></div>
	<div class="updates-hero__accent" aria-hidden="true"></div>
	<div class="updates-hero__container wrap">
		<?php if ( '' !== (string) $args['badge'] ) : ?>
			<span class="updates-hero__badge"><?php echo esc_html( $args['badge'] ); ?></span>
		<?php endif; ?>
		<h1 class="updates-hero__title"><?php echo esc_html( $args['title'] ); ?></h1>
		<?php if ( '' !== (string) $args['description'] ) : ?>
			<?php if ( ! empty( $args['description_is_html'] ) ) : ?>
				<div class="updates-hero__desc"><?php echo wp_kses_post( $args['description'] ); ?></div>
			<?php else : ?>
				<p class="updates-hero__desc"><?php echo esc_html( $args['description'] ); ?></p>
			<?php endif; ?>
		<?php endif; ?>
	</div>
</header>
