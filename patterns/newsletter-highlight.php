<?php
/**
 * Title: Updates & Newsletter Highlight Section
 * Slug: kiwatinook/newsletter-highlight
 * Categories: itm-updates, itm-patterns, featured, call-to-action
 * Description: Homepage split-narrative section highlighting the latest published update or newsletter with an unfiltered archive link.
 * Keywords: newsletter, updates, news, highlight, home, featured, stories
 * Post Types: page, post
 * Inserter: true
 *
 * @package kiwatinook
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$posts_page_id = (int) get_option( 'page_for_posts' );
$archive_url   = $posts_page_id ? get_permalink( $posts_page_id ) : home_url( '/updates/' );
$section_label = __( 'Latest Updates', 'kiwatinook' );
$read_more     = __( 'Read More', 'kiwatinook' );
?>
<!-- wp:group {"metadata":{"name":"Updates and Newsletter Highlight Section"},"tagName":"section","ariaLabel":<?php echo wp_json_encode( $section_label ); ?>,"className":"newsletter-highlight-section page-section constrained-content has-off-white-background-color has-background","layout":{"type":"constrained"}} -->
<section class="wp-block-group newsletter-highlight-section page-section constrained-content has-off-white-background-color has-background" aria-label="<?php echo esc_attr( $section_label ); ?>">
	<!-- wp:columns {"metadata":{"name":"Highlight Grid"},"verticalAlignment":"center","className":"newsletter-highlight-grid"} -->
	<div class="wp-block-columns are-vertically-aligned-center newsletter-highlight-grid">
		<!-- wp:column {"metadata":{"name":"Narrative Column"},"verticalAlignment":"center","className":"newsletter-highlight-content"} -->
		<div class="wp-block-column is-vertically-aligned-center newsletter-highlight-content">
			<!-- wp:paragraph {"className":"culture-badge"} -->
			<p class="culture-badge"><?php esc_html_e( 'Stay Connected', 'kiwatinook' ); ?></p>
			<!-- /wp:paragraph -->

			<!-- wp:heading {"level":2,"className":"newsletter-highlight-title"} -->
			<h2 class="wp-block-heading newsletter-highlight-title"><?php esc_html_e( "Stories from Manitoba's Indigenous Communities", 'kiwatinook' ); ?></h2>
			<!-- /wp:heading -->

			<!-- wp:paragraph {"className":"newsletter-highlight-desc"} -->
			<p class="newsletter-highlight-desc"><?php esc_html_e( 'Explore seasonal highlights, authentic operator milestones, news coverage, and community updates across the province. Our stories and newsletters celebrate the living heritage and traditions that make Manitoba extraordinary.', 'kiwatinook' ); ?></p>
			<!-- /wp:paragraph -->

			<!-- wp:buttons {"className":"newsletter-highlight-buttons"} -->
			<div class="wp-block-buttons newsletter-highlight-buttons">
				<!-- wp:button {"className":"btn btn--primary"} -->
				<div class="wp-block-button btn btn--primary"><a class="wp-block-button__link wp-element-button" href="<?php echo esc_url( $archive_url ); ?>"><?php esc_html_e( 'View All Updates', 'kiwatinook' ); ?></a></div>
				<!-- /wp:button -->

				<!-- wp:button {"className":"btn btn--outline"} -->
				<div class="wp-block-button btn btn--outline"><a class="wp-block-button__link wp-element-button" href="#itm-newsletter-form"><?php esc_html_e( 'Subscribe to Updates', 'kiwatinook' ); ?></a></div>
				<!-- /wp:button -->
			</div>
			<!-- /wp:buttons -->
		</div>
		<!-- /wp:column -->

		<!-- wp:column {"metadata":{"name":"Featured Update Column"},"verticalAlignment":"center","className":"newsletter-highlight-card-col"} -->
		<div class="wp-block-column is-vertically-aligned-center newsletter-highlight-card-col">
			<!-- wp:group {"metadata":{"name":"Featured Badge"},"className":"newsletter-highlight-badge-wrap","layout":{"type":"default"}} -->
			<div class="wp-block-group newsletter-highlight-badge-wrap">
				<!-- wp:paragraph {"className":"newsletter-featured-pill"} -->
				<p class="newsletter-featured-pill"><?php esc_html_e( 'Latest Update', 'kiwatinook' ); ?></p>
				<!-- /wp:paragraph -->
			</div>
			<!-- /wp:group -->

			<!-- wp:query {"queryId":10,"query":{"perPage":1,"pages":0,"offset":0,"postType":"post","order":"desc","orderBy":"date","inherit":false},"className":"newsletter-highlight-query"} -->
			<div class="wp-block-query newsletter-highlight-query">
				<!-- wp:post-template {"className":"newsletter-highlight-template"} -->
					<!-- wp:group {"metadata":{"name":"Featured Update Card"},"tagName":"article","className":"newsletter-featured-card","layout":{"type":"default"}} -->
					<article class="wp-block-group newsletter-featured-card">
						<!-- wp:group {"metadata":{"name":"Card Meta"},"className":"newsletter-featured-card__meta","layout":{"type":"flex","flexWrap":"wrap","justifyContent":"space-between"}} -->
						<div class="wp-block-group newsletter-featured-card__meta">
							<!-- wp:post-terms {"term":"category","className":"newsletter-featured-card__category"} /-->
							<!-- wp:post-date {"format":"F j, Y","className":"newsletter-featured-card__date"} /-->
						</div>
						<!-- /wp:group -->

						<!-- wp:post-title {"level":3,"isLink":true,"className":"newsletter-featured-card__title"} /-->

						<!-- wp:post-excerpt {"moreText":<?php echo wp_json_encode( $read_more ); ?>,"showMoreOnNewLine":true,"className":"newsletter-featured-card__excerpt"} /-->
					</article>
					<!-- /wp:group -->
				<!-- /wp:post-template -->

				<!-- wp:query-no-results -->
					<!-- wp:group {"metadata":{"name":"Empty State Card"},"className":"newsletter-featured-card newsletter-featured-card--empty","layout":{"type":"default"}} -->
					<div class="wp-block-group newsletter-featured-card newsletter-featured-card--empty">
						<!-- wp:heading {"level":3,"className":"newsletter-featured-card__title"} -->
						<h3 class="wp-block-heading newsletter-featured-card__title"><?php esc_html_e( 'Updates Coming Soon', 'kiwatinook' ); ?></h3>
						<!-- /wp:heading -->

						<!-- wp:paragraph -->
						<p><?php esc_html_e( 'Subscribe below to stay informed about our latest news and community newsletters.', 'kiwatinook' ); ?></p>
						<!-- /wp:paragraph -->
					</div>
					<!-- /wp:group -->
				<!-- /wp:query-no-results -->
			</div>
			<!-- /wp:query -->
		</div>
		<!-- /wp:column -->
	</div>
	<!-- /wp:columns -->
</section>
<!-- /wp:group -->
