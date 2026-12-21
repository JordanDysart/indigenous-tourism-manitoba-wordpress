<?php
/**
 * The template for displaying Category Archive pages.
 *
 * @link https://developer.wordpress.org/themes/basics/template-hierarchy/#category
 *
 * @package kiwatinook
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

$cat_title    = single_cat_title( '', false );
$cat_desc     = category_description();
$has_cat_desc = ! empty( $cat_desc );
$hero_desc    = $has_cat_desc
	? $cat_desc
	: sprintf( __( 'Explore all updates, stories, and articles filed under %s.', 'kiwatinook' ), $cat_title );

get_template_part(
	'template-parts/updates-hero',
	null,
	array(
		'badge'               => __( 'Category Archive', 'kiwatinook' ),
		'title'               => $cat_title,
		'description'         => $hero_desc,
		'description_is_html' => $has_cat_desc,
	)
);
?>

<div id="primary" class="content-area">
	<main id="main" class="site-main updates-main">
		<?php
		echo do_blocks( '<!-- wp:pattern {"slug":"kiwatinook/updates-listing"} /-->' );
		?>
	</main><!-- #main -->
</div><!-- #primary -->

<?php
get_footer();
