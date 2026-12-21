<?php
/**
 * The template for displaying the blog / updates index page (Posts page).
 *
 * @link https://developer.wordpress.org/themes/basics/template-hierarchy/#home-page-display
 *
 * @package kiwatinook
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

get_template_part(
	'template-parts/updates-hero',
	null,
	array(
		'badge'               => __( 'Stay Informed', 'kiwatinook' ),
		'title'               => __( 'Latest Updates & Stories', 'kiwatinook' ),
		'description'         => __( 'Explore recent news mentions, community stories, and seasonal newsletters from Indigenous Tourism Manitoba.', 'kiwatinook' ),
		'description_is_html' => false,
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
