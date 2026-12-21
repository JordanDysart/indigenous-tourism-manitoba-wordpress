<?php
/**
 * Updates & Category Archive Header Banner Controls and Helpers
 *
 * Provides WordPress admin controls for assigning, changing, and clearing
 * header banner images on the Updates ("All") page and individual post
 * categories, along with a shared frontend data resolution helper.
 *
 * @package kiwatinook
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Sanitize a banner image attachment ID.
 *
 * Ensures only valid image attachment IDs are persisted; returns 0 otherwise.
 *
 * @param mixed $value Raw input value.
 * @return int Valid image attachment ID, or 0.
 */
function kiwatinook_sanitize_banner_image_id( $value ) {
	$id = absint( $value );
	return ( $id > 0 && wp_attachment_is_image( $id ) ) ? $id : 0;
}

/**
 * Register the Updates ("All") banner option and Category term meta.
 */
function kiwatinook_register_updates_banner_settings() {
	register_setting(
		'kiwatinook_updates_banner_group',
		'kiwatinook_updates_banner_image_id',
		array(
			'type'              => 'integer',
			'sanitize_callback' => 'kiwatinook_sanitize_banner_image_id',
			'default'           => 0,
		)
	);

	register_term_meta(
		'category',
		'kiwatinook_banner_image_id',
		array(
			'type'              => 'integer',
			'single'            => true,
			'sanitize_callback' => 'kiwatinook_sanitize_banner_image_id',
			'show_in_rest'      => true,
		)
	);
}
add_action( 'init', 'kiwatinook_register_updates_banner_settings' );

/**
 * Allow Editors and Administrators (manage_categories) to save the Updates Banner option.
 *
 * @return string Required capability.
 */
function kiwatinook_updates_banner_option_capability() {
	return 'manage_categories';
}
add_filter( 'option_page_capability_kiwatinook_updates_banner_group', 'kiwatinook_updates_banner_option_capability' );

/**
 * Resolve header banner image data for the Updates ("All") page or a category archive.
 *
 * Categories strictly use their own `kiwatinook_banner_image_id` term meta and never
 * inherit or fall back to the Updates ("All") option.
 *
 * @param WP_Term|string|null $context Optional explicit context: WP_Term (category),
 *                                     'all', or null to infer from the main query.
 * @return array {
 *     @type int    $attachment_id Validated attachment ID, or 0.
 *     @type bool   $has_image     Whether a valid image URL was resolved.
 *     @type string $image_url     Full-size attachment URL, or empty string.
 *     @type string $image_alt     Attachment alt text, or empty string.
 *     @type int    $width         Image width in pixels, or 0.
 *     @type int    $height        Image height in pixels, or 0.
 * }
 */
function kiwatinook_get_updates_banner_data( $context = null ) {
	$attachment_id = 0;

	if ( $context instanceof WP_Term ) {
		if ( 'category' === $context->taxonomy ) {
			$attachment_id = (int) get_term_meta( $context->term_id, 'kiwatinook_banner_image_id', true );
		}
	} elseif ( null === $context && is_category() ) {
		$term = get_queried_object();
		if ( $term instanceof WP_Term && 'category' === $term->taxonomy ) {
			$attachment_id = (int) get_term_meta( $term->term_id, 'kiwatinook_banner_image_id', true );
		}
	} elseif ( 'all' === $context || ( null === $context && is_home() ) ) {
		$attachment_id = (int) get_option( 'kiwatinook_updates_banner_image_id', 0 );
	}

	$data = array(
		'attachment_id' => 0,
		'has_image'     => false,
		'image_url'     => '',
		'image_alt'     => '',
		'width'         => 0,
		'height'        => 0,
	);

	if ( $attachment_id > 0 && wp_attachment_is_image( $attachment_id ) ) {
		$src = wp_get_attachment_image_src( $attachment_id, 'full' );
		if ( is_array( $src ) && ! empty( $src[0] ) ) {
			$data['attachment_id'] = $attachment_id;
			$data['has_image']     = true;
			$data['image_url']     = (string) $src[0];
			$data['image_alt']     = (string) get_post_meta( $attachment_id, '_wp_attachment_image_alt', true );
			$data['width']         = isset( $src[1] ) ? (int) $src[1] : 0;
			$data['height']        = isset( $src[2] ) ? (int) $src[2] : 0;
		}
	}

	return $data;
}

/**
 * Register the "Posts -> Updates Banner" admin submenu page.
 */
function kiwatinook_register_updates_banner_admin_menu() {
	add_posts_page(
		__( 'Updates Banner', 'kiwatinook' ),
		__( 'Updates Banner', 'kiwatinook' ),
		'manage_categories',
		'kiwatinook-updates-banner',
		'kiwatinook_render_updates_banner_admin_page'
	);
}
add_action( 'admin_menu', 'kiwatinook_register_updates_banner_admin_menu' );

/**
 * Validate an attachment ID for admin preview rendering ('medium' size).
 *
 * @param int $attachment_id Attachment ID.
 * @return array {
 *     @type int    $attachment_id Validated ID or 0.
 *     @type bool   $has_image     Whether a valid medium preview exists.
 *     @type string $preview_url   Medium preview URL or empty string.
 * }
 */
function kiwatinook_get_admin_banner_preview_state( $attachment_id ) {
	$raw_id = absint( $attachment_id );
	if ( $raw_id > 0 && wp_attachment_is_image( $raw_id ) ) {
		$src = wp_get_attachment_image_src( $raw_id, 'medium' );
		if ( is_array( $src ) && ! empty( $src[0] ) ) {
			return array(
				'attachment_id' => $raw_id,
				'has_image'     => true,
				'preview_url'   => (string) $src[0],
			);
		}
	}

	return array(
		'attachment_id' => 0,
		'has_image'     => false,
		'preview_url'   => '',
	);
}

/**
 * Render the WP Admin "Posts -> Updates Banner" settings page.
 */
function kiwatinook_render_updates_banner_admin_page() {
	if ( ! current_user_can( 'manage_categories' ) ) {
		return;
	}

	settings_errors( 'kiwatinook_updates_banner_group' );
	settings_errors( 'general' );

	$preview = kiwatinook_get_admin_banner_preview_state( get_option( 'kiwatinook_updates_banner_image_id', 0 ) );

	$categories = get_categories(
		array(
			'hide_empty' => false,
			'orderby'    => 'name',
			'order'      => 'ASC',
		)
	);

	$updates_page_id  = (int) get_option( 'page_for_posts', 0 );
	$updates_page_url = $updates_page_id > 0 ? get_permalink( $updates_page_id ) : home_url( '/' );
	?>
	<div class="wrap">
		<h1><?php esc_html_e( 'Updates & Category Header Banners', 'kiwatinook' ); ?></h1>
		<p>
			<?php
			esc_html_e(
				'Assign, change, or clear the header banner image displayed on the unfiltered Updates ("All") page. Individual post categories can be configured on their own Category edit screens and will fall back to the theme gradient banner when no custom image is set.',
				'kiwatinook'
			);
			?>
		</p>

		<div class="card" style="max-width: 780px; padding: 1.25rem 1.5rem; margin-top: 1rem;">
			<h2 style="margin-top: 0;"><?php esc_html_e( 'Updates ("All") Header Banner', 'kiwatinook' ); ?></h2>
			<?php if ( $updates_page_url ) : ?>
				<p>
					<a href="<?php echo esc_url( $updates_page_url ); ?>" target="_blank" rel="noopener noreferrer">
						<?php esc_html_e( 'View Updates ("All") Page', 'kiwatinook' ); ?> &rarr;
					</a>
				</p>
			<?php endif; ?>

			<form method="post" action="options.php">
				<?php settings_fields( 'kiwatinook_updates_banner_group' ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row">
							<label for="kiwatinook-updates-banner-image-id"><?php esc_html_e( 'Banner Image', 'kiwatinook' ); ?></label>
						</th>
						<td>
							<div class="kiwatinook-banner-field-wrap">
								<input
									type="hidden"
									id="kiwatinook-updates-banner-image-id"
									name="kiwatinook_updates_banner_image_id"
									class="kiwatinook-banner-image-id"
									value="<?php echo esc_attr( $preview['attachment_id'] ); ?>"
								/>
								<div class="kiwatinook-banner-preview-wrap" style="margin-bottom: 10px;">
									<img
										src="<?php echo esc_url( $preview['preview_url'] ); ?>"
										alt=""
										class="kiwatinook-banner-preview-img"
										style="max-width: 320px; width: 100%; height: auto; border-radius: 6px; border: 1px solid #ccd0d4; display: <?php echo $preview['has_image'] ? 'block' : 'none'; ?>;"
									/>
								</div>
								<p>
									<button type="button" class="button button-secondary kiwatinook-select-banner-btn">
										<?php echo $preview['has_image'] ? esc_html__( 'Change Image', 'kiwatinook' ) : esc_html__( 'Select Banner Image', 'kiwatinook' ); ?>
									</button>
									<button
										type="button"
										class="button-link kiwatinook-remove-banner-btn"
										style="color: #b32d2e; margin-left: 10px; display: <?php echo $preview['has_image'] ? 'inline-block' : 'none'; ?>;"
									>
										<?php esc_html_e( 'Remove Image', 'kiwatinook' ); ?>
									</button>
								</p>
								<p class="description">
									<?php esc_html_e( 'Displayed across the page-spanning header banner on the unfiltered Updates ("All") index. Clear and save to revert to the theme gradient banner.', 'kiwatinook' ); ?>
								</p>
							</div>
						</td>
					</tr>
				</table>
				<?php submit_button( __( 'Save Updates Banner', 'kiwatinook' ) ); ?>
			</form>
		</div>

		<h2 style="margin-top: 2rem;"><?php esc_html_e( 'Category Archive Banners', 'kiwatinook' ); ?></h2>
		<p>
			<?php
			esc_html_e(
				'Each post category manages its own banner image independently (without inheriting the Updates "All" image). Categories without a custom image display the theme gradient fallback.',
				'kiwatinook'
			);
			?>
		</p>

		<table class="widefat striped" style="max-width: 960px; margin-top: 0.75rem;">
			<thead>
				<tr>
					<th scope="col"><?php esc_html_e( 'Category', 'kiwatinook' ); ?></th>
					<th scope="col"><?php esc_html_e( 'Slug', 'kiwatinook' ); ?></th>
					<th scope="col"><?php esc_html_e( 'Current Banner', 'kiwatinook' ); ?></th>
					<th scope="col"><?php esc_html_e( 'Actions', 'kiwatinook' ); ?></th>
				</tr>
			</thead>
			<tbody>
				<?php if ( ! empty( $categories ) && ! is_wp_error( $categories ) ) : ?>
					<?php foreach ( $categories as $cat ) : ?>
						<?php
						$cat_meta_id = get_term_meta( $cat->term_id, 'kiwatinook_banner_image_id', true );
						$cat_preview = kiwatinook_get_admin_banner_preview_state( $cat_meta_id );
						$edit_link   = get_edit_term_link( $cat->term_id, 'category' );
						$view_link   = get_term_link( $cat, 'category' );
						?>
						<tr>
							<td><strong><?php echo esc_html( $cat->name ); ?></strong></td>
							<td><code><?php echo esc_html( $cat->slug ); ?></code></td>
							<td>
								<?php if ( $cat_preview['has_image'] ) : ?>
									<img
										src="<?php echo esc_url( $cat_preview['preview_url'] ); ?>"
										alt=""
										style="max-width: 120px; height: auto; border-radius: 4px; border: 1px solid #ccd0d4; display: block; margin-bottom: 4px;"
									/>
									<span class="description"><?php echo esc_html( get_the_title( $cat_preview['attachment_id'] ) ); ?></span>
								<?php else : ?>
									<span class="description"><?php esc_html_e( 'Theme Gradient Fallback', 'kiwatinook' ); ?></span>
								<?php endif; ?>
							</td>
							<td>
								<?php if ( $edit_link ) : ?>
									<a class="button button-small" href="<?php echo esc_url( $edit_link ); ?>">
										<?php esc_html_e( 'Edit Category', 'kiwatinook' ); ?>
									</a>
								<?php endif; ?>
								<?php if ( $view_link && ! is_wp_error( $view_link ) ) : ?>
									<a class="button-link" style="margin-left: 8px;" href="<?php echo esc_url( $view_link ); ?>" target="_blank" rel="noopener noreferrer">
										<?php esc_html_e( 'View Archive', 'kiwatinook' ); ?>
									</a>
								<?php endif; ?>
							</td>
						</tr>
					<?php endforeach; ?>
				<?php else : ?>
					<tr>
						<td colspan="4"><?php esc_html_e( 'No categories found.', 'kiwatinook' ); ?></td>
					</tr>
				<?php endif; ?>
			</tbody>
		</table>
	</div>
	<?php
}

/**
 * Render the Banner Image control on the Add New Category screen (`edit-tags.php?taxonomy=category`).
 */
function kiwatinook_render_category_add_banner_field() {
	?>
	<div class="form-field term-banner-image-wrap kiwatinook-banner-field-wrap">
		<label for="kiwatinook-banner-image-id-add"><?php esc_html_e( 'Header Banner Image', 'kiwatinook' ); ?></label>
		<?php wp_nonce_field( 'kiwatinook_save_category_banner', 'kiwatinook_category_banner_nonce' ); ?>
		<input
			type="hidden"
			id="kiwatinook-banner-image-id-add"
			name="kiwatinook_banner_image_id"
			class="kiwatinook-banner-image-id"
			value=""
		/>
		<div class="kiwatinook-banner-preview-wrap" style="margin: 8px 0;">
			<img
				src=""
				alt=""
				class="kiwatinook-banner-preview-img"
				style="max-width: 260px; width: 100%; height: auto; border-radius: 6px; border: 1px solid #ccd0d4; display: none;"
			/>
		</div>
		<p>
			<button type="button" class="button button-secondary kiwatinook-select-banner-btn">
				<?php esc_html_e( 'Select Banner Image', 'kiwatinook' ); ?>
			</button>
			<button
				type="button"
				class="button-link kiwatinook-remove-banner-btn"
				style="color: #b32d2e; margin-left: 10px; display: none;"
			>
				<?php esc_html_e( 'Remove Image', 'kiwatinook' ); ?>
			</button>
		</p>
		<p class="description">
			<?php esc_html_e( 'Optional custom header banner image for this category archive page. Leave empty to use the theme gradient fallback.', 'kiwatinook' ); ?>
		</p>
	</div>
	<?php
}
add_action( 'category_add_form_fields', 'kiwatinook_render_category_add_banner_field' );

/**
 * Render the Banner Image control on the Edit Category screen (`term.php?taxonomy=category`).
 *
 * @param WP_Term $term Current category term object.
 */
function kiwatinook_render_category_edit_banner_field( $term ) {
	$raw_id  = ( $term instanceof WP_Term ) ? get_term_meta( $term->term_id, 'kiwatinook_banner_image_id', true ) : 0;
	$preview = kiwatinook_get_admin_banner_preview_state( $raw_id );
	?>
	<tr class="form-field term-banner-image-wrap kiwatinook-banner-field-wrap">
		<th scope="row">
			<label for="kiwatinook-banner-image-id-edit"><?php esc_html_e( 'Header Banner Image', 'kiwatinook' ); ?></label>
		</th>
		<td>
			<?php wp_nonce_field( 'kiwatinook_save_category_banner', 'kiwatinook_category_banner_nonce' ); ?>
			<input
				type="hidden"
				id="kiwatinook-banner-image-id-edit"
				name="kiwatinook_banner_image_id"
				class="kiwatinook-banner-image-id"
				value="<?php echo $preview['has_image'] ? esc_attr( $preview['attachment_id'] ) : ''; ?>"
			/>
			<div class="kiwatinook-banner-preview-wrap" style="margin: 4px 0 10px;">
				<img
					src="<?php echo esc_url( $preview['preview_url'] ); ?>"
					alt=""
					class="kiwatinook-banner-preview-img"
					style="max-width: 320px; width: 100%; height: auto; border-radius: 6px; border: 1px solid #ccd0d4; display: <?php echo $preview['has_image'] ? 'block' : 'none'; ?>;"
				/>
			</div>
			<p>
				<button type="button" class="button button-secondary kiwatinook-select-banner-btn">
					<?php echo $preview['has_image'] ? esc_html__( 'Change Image', 'kiwatinook' ) : esc_html__( 'Select Banner Image', 'kiwatinook' ); ?>
				</button>
				<button
					type="button"
					class="button-link kiwatinook-remove-banner-btn"
					style="color: #b32d2e; margin-left: 10px; display: <?php echo $preview['has_image'] ? 'inline-block' : 'none'; ?>;"
				>
					<?php esc_html_e( 'Remove Image', 'kiwatinook' ); ?>
				</button>
			</p>
			<p class="description">
				<?php esc_html_e( 'Optional custom header banner image for this category archive page. Leave empty to use the theme gradient fallback.', 'kiwatinook' ); ?>
			</p>
		</td>
	</tr>
	<?php
}
add_action( 'category_edit_form_fields', 'kiwatinook_render_category_edit_banner_field' );

/**
 * Save or clear the `kiwatinook_banner_image_id` term meta when a category is created or edited.
 *
 * Returns early without modifying meta if our form nonce is absent (e.g., Quick Edit,
 * programmatic `wp_insert_term()` / `wp_update_term()`, or WP-CLI).
 *
 * @param int $term_id Term ID.
 */
function kiwatinook_save_category_banner_meta( $term_id ) {
	if ( ! isset( $_POST['kiwatinook_category_banner_nonce'] ) ) {
		return;
	}

	$nonce = sanitize_text_field( wp_unslash( $_POST['kiwatinook_category_banner_nonce'] ) );
	if ( ! wp_verify_nonce( $nonce, 'kiwatinook_save_category_banner' ) ) {
		return;
	}

	if ( ! current_user_can( 'manage_categories' ) ) {
		return;
	}

	$raw_id   = isset( $_POST['kiwatinook_banner_image_id'] ) ? wp_unslash( $_POST['kiwatinook_banner_image_id'] ) : 0;
	$image_id = kiwatinook_sanitize_banner_image_id( $raw_id );

	if ( $image_id > 0 ) {
		update_term_meta( $term_id, 'kiwatinook_banner_image_id', $image_id );
	} else {
		delete_term_meta( $term_id, 'kiwatinook_banner_image_id' );
	}
}
add_action( 'created_category', 'kiwatinook_save_category_banner_meta' );
add_action( 'edited_category', 'kiwatinook_save_category_banner_meta' );

/**
 * Enqueue WP Media selector scripts only on the Updates Banner and Category admin screens.
 *
 * @param string $hook Current admin page hook suffix.
 */
function kiwatinook_enqueue_updates_banner_admin_scripts( $hook ) {
	$is_banner_page     = ( 'posts_page_kiwatinook-updates-banner' === $hook );
	$screen             = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
	$is_category_screen = (
		in_array( $hook, array( 'edit-tags.php', 'term.php' ), true ) &&
		$screen &&
		'category' === $screen->taxonomy
	);

	if ( ! $is_banner_page && ! $is_category_screen ) {
		return;
	}

	wp_enqueue_media();

	$i18n = array(
		'modalTitle'  => __( 'Select Header Banner Image', 'kiwatinook' ),
		'buttonText'  => __( 'Use this image', 'kiwatinook' ),
		'selectLabel' => __( 'Select Banner Image', 'kiwatinook' ),
		'changeLabel' => __( 'Change Image', 'kiwatinook' ),
	);

	$inline_js = sprintf(
		'(function($) {
			var labels = %s;

			function resetBannerField($wrap) {
				$wrap.find(".kiwatinook-banner-image-id").val("");
				$wrap.find(".kiwatinook-banner-preview-img").attr("src", "").hide();
				$wrap.find(".kiwatinook-select-banner-btn").text(labels.selectLabel);
				$wrap.find(".kiwatinook-remove-banner-btn").hide();
			}

			$(document).on("click", ".kiwatinook-select-banner-btn", function(e) {
				e.preventDefault();
				var $btn = $(this);
				var $wrap = $btn.closest(".kiwatinook-banner-field-wrap");
				var $input = $wrap.find(".kiwatinook-banner-image-id");
				var $preview = $wrap.find(".kiwatinook-banner-preview-img");
				var $removeBtn = $wrap.find(".kiwatinook-remove-banner-btn");

				var frame = wp.media({
					title: labels.modalTitle,
					button: { text: labels.buttonText },
					library: { type: "image" },
					multiple: false
				});

				frame.on("select", function() {
					var selection = frame.state().get("selection").first();
					if (!selection) {
						return;
					}
					var attachment = selection.toJSON();
					if (!attachment || !attachment.id) {
						return;
					}
					var previewUrl = (attachment.sizes && attachment.sizes.medium)
						? attachment.sizes.medium.url
						: attachment.url;

					$input.val(attachment.id);
					$preview.attr("src", previewUrl).show();
					$btn.text(labels.changeLabel);
					$removeBtn.show();
				});

				frame.open();
			});

			$(document).on("click", ".kiwatinook-remove-banner-btn", function(e) {
				e.preventDefault();
				var $wrap = $(this).closest(".kiwatinook-banner-field-wrap");
				resetBannerField($wrap);
				$wrap.find(".kiwatinook-banner-image-id").val("0");
			});

			$(document).ajaxSuccess(function(event, xhr, settings) {
				if (!settings || typeof settings.data !== "string") {
					return;
				}
				if (settings.data.indexOf("action=add-tag") === -1) {
					return;
				}
				if (xhr && typeof xhr.responseText === "string" && xhr.responseText.indexOf("<wp_error>") !== -1) {
					return;
				}
				var $addFormWrap = $("#addtag .kiwatinook-banner-field-wrap");
				if ($addFormWrap.length) {
					resetBannerField($addFormWrap);
				}
			});
		})(jQuery);',
		wp_json_encode( $i18n )
	);

	wp_add_inline_script( 'media-editor', $inline_js );
}
add_action( 'admin_enqueue_scripts', 'kiwatinook_enqueue_updates_banner_admin_scripts' );
