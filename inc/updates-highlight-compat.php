<?php
/**
 * Frontend Compatibility Layer for Saved Homepage Highlight Sections
 *
 * Protects existing pages (such as the production Home page) that have already
 * saved the legacy `kiwatinook/newsletter-highlight` pattern markup in post_content:
 *  - Removes the restrictive `newsletter` category filter on `.newsletter-highlight-query`
 *    so the newest published post across all categories (News, Newsletter, etc.) renders.
 *  - Rewrites legacy `/category/newsletter/` CTA links to the unfiltered Updates page.
 *  - Generalizes legacy labels ("View All Newsletters", "Latest Edition", "Read Full Edition")
 *    and replaces hardcoded "Newsletter" card badges with the rendered post's actual categories.
 *
 * Strictly frontend-only: never runs in WP Admin or REST API requests, so Gutenberg
 * block validation in the editor remains 100% clean.
 *
 * @package kiwatinook
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Determine whether current execution is a frontend HTML render context.
 *
 * @return bool
 */
function kiwatinook_is_frontend_render_context() {
	if ( is_admin() ) {
		return false;
	}
	if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) {
		return false;
	}
	if ( function_exists( 'wp_is_json_request' ) && wp_is_json_request() ) {
		return false;
	}
	return true;
}

/**
 * Resolve the canonical unfiltered Updates collection page URL.
 *
 * @return string
 */
function kiwatinook_get_unfiltered_updates_url() {
	$posts_page_id = (int) get_option( 'page_for_posts' );
	return $posts_page_id ? get_permalink( $posts_page_id ) : home_url( '/updates/' );
}

/**
 * Recursively update legacy excerpt link text ("Read Full Edition" -> "Read More")
 * inside the highlight query's inner blocks.
 *
 * @param array $blocks Parsed inner blocks array (by reference).
 * @return void
 */
function kiwatinook_compat_update_highlight_inner_blocks( array &$blocks ) {
	foreach ( $blocks as &$child ) {
		if (
			isset( $child['blockName'] )
			&& 'core/post-excerpt' === $child['blockName']
			&& isset( $child['attrs']['moreText'] )
			&& 'Read Full Edition' === $child['attrs']['moreText']
		) {
			$child['attrs']['moreText'] = __( 'Read More', 'kiwatinook' );
		}

		if ( ! empty( $child['innerBlocks'] ) && is_array( $child['innerBlocks'] ) ) {
			kiwatinook_compat_update_highlight_inner_blocks( $child['innerBlocks'] );
		}
	}
	unset( $child );
}

/**
 * Filter parsed block data before rendering so legacy `.newsletter-highlight-query`
 * blocks query the latest published post across all categories.
 *
 * @param array $parsed_block The block being rendered.
 * @return array
 */
function kiwatinook_compat_highlight_query_block( $parsed_block ) {
	if ( ! kiwatinook_is_frontend_render_context() ) {
		return $parsed_block;
	}

	if ( 'core/query' !== ( $parsed_block['blockName'] ?? '' ) ) {
		return $parsed_block;
	}

	$class_name = $parsed_block['attrs']['className'] ?? '';
	if ( ! is_string( $class_name ) || false === strpos( $class_name, 'newsletter-highlight-query' ) ) {
		return $parsed_block;
	}

	// Remove restrictive category filter (e.g., newsletter-only taxQuery or categoryIds)
	if ( isset( $parsed_block['attrs']['query']['taxQuery']['category'] ) ) {
		unset( $parsed_block['attrs']['query']['taxQuery']['category'] );
		if ( empty( $parsed_block['attrs']['query']['taxQuery'] ) ) {
			unset( $parsed_block['attrs']['query']['taxQuery'] );
		}
	}

	if ( isset( $parsed_block['attrs']['query']['categoryIds'] ) ) {
		unset( $parsed_block['attrs']['query']['categoryIds'] );
	}

	// Generalize legacy excerpt "Read Full Edition" CTA text
	if ( ! empty( $parsed_block['innerBlocks'] ) && is_array( $parsed_block['innerBlocks'] ) ) {
		kiwatinook_compat_update_highlight_inner_blocks( $parsed_block['innerBlocks'] );
	}

	return $parsed_block;
}
add_filter( 'render_block_data', 'kiwatinook_compat_highlight_query_block', 10, 1 );

/**
 * Build dynamic category pill markup for a given post ID, matching wp:post-terms structure.
 *
 * @param int $post_id WordPress post ID.
 * @return string
 */
function kiwatinook_render_dynamic_category_pills( $post_id ) {
	$categories = get_the_category( $post_id );
	if ( empty( $categories ) || is_wp_error( $categories ) ) {
		return '<span class="itm-post-card__category">' . esc_html__( 'Update', 'kiwatinook' ) . '</span>';
	}

	$default_cat_id = (int) get_option( 'default_category' );
	$filtered       = array_values(
		array_filter(
			$categories,
			function ( $cat ) use ( $default_cat_id ) {
				return (int) $cat->term_id !== $default_cat_id;
			}
		)
	);

	$display_cats = ! empty( $filtered ) ? $filtered : $categories;
	$links        = array();

	foreach ( $display_cats as $cat ) {
		$cat_link = get_category_link( $cat->term_id );
		if ( ! is_wp_error( $cat_link ) ) {
			$links[] = sprintf(
				'<a href="%s" rel="tag">%s</a>',
				esc_url( $cat_link ),
				esc_html( $cat->name )
			);
		}
	}

	if ( empty( $links ) ) {
		return '<span class="itm-post-card__category">' . esc_html__( 'Update', 'kiwatinook' ) . '</span>';
	}

	return '<div class="newsletter-featured-card__category wp-block-post-terms">' . implode( '', $links ) . '</div>';
}

/**
 * Normalize legacy rendered markup for saved `.newsletter-highlight-section` blocks on the frontend.
 *
 * @param string $block_content The rendered block HTML.
 * @param array  $block         The full block, including name and attributes.
 * @return string
 */
function kiwatinook_compat_highlight_section_markup( $block_content, $block ) {
	if ( ! kiwatinook_is_frontend_render_context() || empty( $block_content ) ) {
		return $block_content;
	}

	$class_name = $block['attrs']['className'] ?? '';
	if ( ! is_string( $class_name ) || false === strpos( $class_name, 'newsletter-highlight-section' ) ) {
		return $block_content;
	}

	$updates_url = kiwatinook_get_unfiltered_updates_url();

	// 1. Rewrite any /category/newsletter/ link to the unfiltered Updates page
	$block_content = preg_replace(
		'/\bhref=(["\'])[^"\']*\/category\/newsletter\/?(?:\?[^"\']*)?\1/i',
		'href="' . esc_url( $updates_url ) . '"',
		$block_content
	);

	// 2. Generalize legacy section aria-label and button/pill copy
	$block_content = str_replace(
		'aria-label="Latest Newsletters"',
		'aria-label="' . esc_attr__( 'Latest Updates', 'kiwatinook' ) . '"',
		$block_content
	);

	$block_content = preg_replace(
		'/(<a\b[^>]*class="[^"]*wp-block-button__link[^"]*"[^>]*>\s*)View All Newsletters(\s*<\/a>)/i',
		'$1' . esc_html__( 'View All Updates', 'kiwatinook' ) . '$2',
		$block_content
	);

	$block_content = preg_replace(
		'/(<span\b[^>]*class="[^"]*newsletter-featured-pill[^"]*"[^>]*>\s*)Latest Edition(\s*<\/span>)/i',
		'$1' . esc_html__( 'Latest Update', 'kiwatinook' ) . '$2',
		$block_content
	);

	// 3. Replace legacy hardcoded "Newsletter" card badge with the rendered post's actual category pill(s)
	if ( preg_match( '/<span\b[^>]*class="[^"]*itm-post-card__category[^"]*"[^>]*>\s*Newsletter\s*<\/span>/i', $block_content ) ) {
		$post_id = 0;
		if ( preg_match( '/<li\b[^>]*class="[^"]*\bpost-(\d+)\b/i', $block_content, $matches ) ) {
			$post_id = (int) $matches[1];
		}

		if ( $post_id > 0 ) {
			$dynamic_pills = kiwatinook_render_dynamic_category_pills( $post_id );
			$block_content = preg_replace(
				'/<span\b[^>]*class="[^"]*itm-post-card__category[^"]*"[^>]*>\s*Newsletter\s*<\/span>/i',
				$dynamic_pills,
				$block_content,
				1
			);
		}
	}

	return $block_content;
}
add_filter( 'render_block_core/group', 'kiwatinook_compat_highlight_section_markup', 10, 2 );
