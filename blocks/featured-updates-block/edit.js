import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	PanelBody,
	TextControl,
	TextareaControl,
	ToggleControl,
	SelectControl,
	RangeControl,
	Button,
	Spinner,
} from '@wordpress/components';
import { useEntityRecords } from '@wordpress/core-data';
import { Fragment, useMemo, useState } from '@wordpress/element';

import metadata from './block.json';

/**
 * Strip HTML tags and decode HTML entities cleanly for editor text previews.
 *
 * @param {string} html Raw HTML string from REST API.
 * @return {string} Plain text string.
 */
function stripHtml( html ) {
	if ( ! html ) {
		return '';
	}
	if ( typeof window !== 'undefined' && window.DOMParser ) {
		const doc = new window.DOMParser().parseFromString( html, 'text/html' );
		return ( doc.body.textContent || '' ).replace( /\s+/g, ' ' ).trim();
	}
	return html.replace( /<[^>]+>/g, '' ).replace( /\s+/g, ' ' ).trim();
}

/**
 * Trim plain text to a maximum word count for card excerpt previews.
 *
 * @param {string} text     Plain text.
 * @param {number} maxWords Max word count.
 * @return {string}
 */
function trimWords( text, maxWords = 24 ) {
	if ( ! text ) {
		return '';
	}
	const words = text.split( /\s+/ ).filter( Boolean );
	if ( words.length <= maxWords ) {
		return text;
	}
	return `${ words.slice( 0, maxWords ).join( ' ' ) }\u2026`;
}

/**
 * Format an ISO date string as "Month Day, Year".
 *
 * @param {string} isoDate Post date string.
 * @return {string}
 */
function formatDate( isoDate ) {
	if ( ! isoDate ) {
		return '';
	}
	const parsed = new Date( isoDate );
	if ( Number.isNaN( parsed.getTime() ) ) {
		return '';
	}
	return parsed.toLocaleDateString( 'en-US', {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
	} );
}

/**
 * Extract featured image URL from an embedded REST post record.
 *
 * @param {Object} post WP REST post object with _embedded.
 * @return {string}
 */
function getFeaturedImageUrl( post ) {
	const media = post?._embedded?.[ 'wp:featuredmedia' ]?.[ 0 ];
	if ( ! media ) {
		return '';
	}
	return (
		media.media_details?.sizes?.medium_large?.source_url ||
		media.media_details?.sizes?.large?.source_url ||
		media.source_url ||
		''
	);
}

/**
 * Extract category term names from an embedded REST post record.
 *
 * @param {Object} post WP REST post object with _embedded.
 * @return {string[]}
 */
function getPostCategoryNames( post ) {
	const termGroups = post?._embedded?.[ 'wp:term' ] || [];
	const categories = termGroups.flat().filter( ( term ) => term?.taxonomy === 'category' );
	const nonDefault = categories.filter( ( term ) => term.slug !== 'uncategorized' );
	const display = nonDefault.length > 0 ? nonDefault : categories;
	return display.map( ( term ) => stripHtml( term.name ) );
}

registerBlockType( metadata.name, {
	edit( { attributes, setAttributes } ) {
		const {
			eyebrow,
			title,
			subtitle,
			showViewAll,
			viewAllText,
			viewAllUrl,
			selectionMode,
			manualPostIds,
			selectedCategorySlug,
			numberOfPosts,
			orderBy,
			order,
			columns,
			showImage,
			showCategory,
			showDate,
			showExcerpt,
			readMoreText,
			backgroundColor,
		} = attributes;

		const [ searchTerm, setSearchTerm ] = useState( '' );
		const [ pickerCategoryId, setPickerCategoryId ] = useState( '' );

		const safeManualIds = useMemo(
			() => ( Array.isArray( manualPostIds ) ? manualPostIds.map( Number ).filter( Boolean ) : [] ),
			[ manualPostIds ]
		);

		// 1. Fetch categories dynamically from WordPress
		const { records: categories = [] } = useEntityRecords( 'taxonomy', 'category', {
			per_page: 50,
			hide_empty: false,
			orderby: 'name',
			order: 'asc',
		} );

		const categoryOptions = useMemo( () => {
			const opts = [ { label: 'All Categories', value: '' } ];
			( categories || [] ).forEach( ( cat ) => {
				if ( cat.slug !== 'uncategorized' ) {
					opts.push( { label: stripHtml( cat.name ), value: cat.slug } );
				}
			} );
			return opts;
		}, [ categories ] );

		const pickerCategoryOptions = useMemo( () => {
			const opts = [ { label: 'All Categories', value: '' } ];
			( categories || [] ).forEach( ( cat ) => {
				if ( cat.slug !== 'uncategorized' ) {
					opts.push( { label: stripHtml( cat.name ), value: String( cat.id ) } );
				}
			} );
			return opts;
		}, [ categories ] );

		// 2. Fetch picker candidate posts (Manual Mode search)
		const pickerQueryArgs = useMemo( () => {
			const args = {
				per_page: 15,
				status: 'publish',
				orderby: 'date',
				order: 'desc',
				_embed: true,
			};
			if ( searchTerm.trim() ) {
				args.search = searchTerm.trim();
			}
			if ( pickerCategoryId ) {
				args.categories = [ parseInt( pickerCategoryId, 10 ) ];
			}
			return args;
		}, [ searchTerm, pickerCategoryId ] );

		const {
			records: pickerPosts = [],
			isResolving: isPickerLoading,
		} = useEntityRecords( 'postType', 'post', pickerQueryArgs, {
			enabled: selectionMode === 'manual',
		} );

		// 3. Fetch selected posts for Manual Mode preview (preserving custom order)
		const selectedQueryArgs = useMemo( () => {
			if ( safeManualIds.length === 0 ) {
				return { per_page: 1 };
			}
			return {
				include: safeManualIds,
				per_page: Math.max( safeManualIds.length, 1 ),
				status: 'publish',
				_embed: true,
			};
		}, [ safeManualIds ] );

		const {
			records: fetchedManualPosts = [],
			isResolving: isManualLoading,
		} = useEntityRecords( 'postType', 'post', selectedQueryArgs, {
			enabled: selectionMode === 'manual' && safeManualIds.length > 0,
		} );

		const orderedManualPosts = useMemo( () => {
			if ( ! fetchedManualPosts || fetchedManualPosts.length === 0 ) {
				return [];
			}
			const byId = new Map( fetchedManualPosts.map( ( p ) => [ p.id, p ] ) );
			return safeManualIds.map( ( id ) => byId.get( id ) ).filter( Boolean );
		}, [ fetchedManualPosts, safeManualIds ] );

		// 4. Fetch posts for Automatic / Query Mode preview
		const matchedCategoryId = useMemo( () => {
			if ( ! selectedCategorySlug || ! categories ) {
				return null;
			}
			const found = categories.find( ( c ) => c.slug === selectedCategorySlug );
			return found ? found.id : null;
		}, [ selectedCategorySlug, categories ] );

		const autoQueryArgs = useMemo( () => {
			const args = {
				per_page: numberOfPosts || 3,
				status: 'publish',
				// REST API does not natively accept 'rand' without custom param; preview using 'date'
				orderby: orderBy === 'title' ? 'title' : 'date',
				order: ( order || 'DESC' ).toLowerCase(),
				_embed: true,
			};
			if ( matchedCategoryId ) {
				args.categories = [ matchedCategoryId ];
			}
			return args;
		}, [ numberOfPosts, orderBy, order, matchedCategoryId ] );

		const {
			records: autoPosts = [],
			isResolving: isAutoLoading,
		} = useEntityRecords( 'postType', 'post', autoQueryArgs, {
			enabled: selectionMode === 'query',
		} );

		// Handlers for manual selection list
		const addPostId = ( postId ) => {
			if ( ! safeManualIds.includes( postId ) ) {
				setAttributes( { manualPostIds: [ ...safeManualIds, postId ] } );
			}
		};

		const removePostId = ( postId ) => {
			setAttributes( {
				manualPostIds: safeManualIds.filter( ( id ) => id !== postId ),
			} );
		};

		const movePostId = ( index, direction ) => {
			const targetIndex = index + direction;
			if ( targetIndex < 0 || targetIndex >= safeManualIds.length ) {
				return;
			}
			const updated = [ ...safeManualIds ];
			const [ moved ] = updated.splice( index, 1 );
			updated.splice( targetIndex, 0, moved );
			setAttributes( { manualPostIds: updated } );
		};

		const previewPosts = selectionMode === 'manual' ? orderedManualPosts : ( autoPosts || [] );
		const isPreviewLoading = selectionMode === 'manual'
			? ( safeManualIds.length > 0 && isManualLoading )
			: isAutoLoading;

		const bgClass = [ 'off-white', 'white', 'transparent' ].includes( backgroundColor )
			? backgroundColor
			: 'off-white';

		const blockProps = useBlockProps( {
			className: `featured-updates-block bg-${ bgClass }`,
		} );

		return (
			<Fragment>
				<InspectorControls>
					<PanelBody title="Post Selection" initialOpen={ true }>
						<SelectControl
							label="Selection Mode"
							value={ selectionMode || 'manual' }
							options={ [
								{ label: 'Manually Select Specific Posts', value: 'manual' },
								{ label: 'Latest Posts (Automatic)', value: 'query' },
							] }
							onChange={ ( value ) => setAttributes( { selectionMode: value } ) }
						/>

						{ selectionMode === 'manual' ? (
							<Fragment>
								<div style={ { marginBottom: '16px' } }>
									<div style={ {
										display: 'flex',
										justifyContent: 'space-between',
										alignItems: 'center',
										marginBottom: '8px',
									} }>
										<strong style={ { fontSize: '12px', textTransform: 'uppercase', color: '#1e1e1e' } }>
											Selected Posts ({ safeManualIds.length })
										</strong>
										{ safeManualIds.length > 0 && (
											<Button
												variant="link"
												isDestructive
												onClick={ () => setAttributes( { manualPostIds: [] } ) }
												style={ { fontSize: '12px', height: 'auto', padding: 0 } }
											>
												Clear all
											</Button>
										) }
									</div>

									{ safeManualIds.length === 0 ? (
										<p style={ { fontSize: '12px', color: '#637381', margin: '0 0 12px' } }>
											No posts selected yet. Use the picker below to choose up to 3 (or more) news or newsletter posts.
										</p>
									) : (
										<ul style={ {
											listStyle: 'none',
											margin: '0 0 12px',
											padding: 0,
											display: 'flex',
											flexDirection: 'column',
											gap: '6px',
										} }>
											{ safeManualIds.map( ( postId, index ) => {
												const postObj = orderedManualPosts.find( ( p ) => p.id === postId );
												const postLabel = postObj
													? stripHtml( postObj.title?.rendered )
													: `Post #${ postId }`;

												return (
													<li
														key={ postId }
														style={ {
															display: 'flex',
															alignItems: 'center',
															justifyContent: 'space-between',
															gap: '6px',
															padding: '6px 8px',
															backgroundColor: '#f6f7f7',
															border: '1px solid #dcdcde',
															borderRadius: '4px',
															fontSize: '12px',
														} }
													>
														<span style={ {
															flex: 1,
															overflow: 'hidden',
															textOverflow: 'ellipsis',
															whiteSpace: 'nowrap',
															fontWeight: 500,
														} } title={ postLabel }>
															{ index + 1 }. { postLabel }
														</span>
														<span style={ { display: 'inline-flex', gap: '2px', flexShrink: 0 } }>
															<Button
																size="small"
																variant="tertiary"
																disabled={ index === 0 }
																onClick={ () => movePostId( index, -1 ) }
																label="Move earlier"
																style={ { minWidth: '24px', padding: '0 4px' } }
															>
																&uarr;
															</Button>
															<Button
																size="small"
																variant="tertiary"
																disabled={ index === safeManualIds.length - 1 }
																onClick={ () => movePostId( index, 1 ) }
																label="Move later"
																style={ { minWidth: '24px', padding: '0 4px' } }
															>
																&darr;
															</Button>
															<Button
																size="small"
																variant="tertiary"
																isDestructive
																onClick={ () => removePostId( postId ) }
																label="Remove post"
																style={ { minWidth: '24px', padding: '0 4px' } }
															>
																&times;
															</Button>
														</span>
													</li>
												);
											} ) }
										</ul>
									) }
								</div>

								<div style={ { borderTop: '1px solid #e0e0e0', paddingTop: '12px' } }>
									<TextControl
										label="Search News & Newsletters"
										placeholder="Type title keywords..."
										value={ searchTerm }
										onChange={ setSearchTerm }
									/>
									<SelectControl
										label="Filter Picker by Category"
										value={ pickerCategoryId }
										options={ pickerCategoryOptions }
										onChange={ setPickerCategoryId }
									/>

									<div style={ {
										maxHeight: '220px',
										overflowY: 'auto',
										border: '1px solid #dcdcde',
										borderRadius: '4px',
										backgroundColor: '#ffffff',
									} }>
										{ isPickerLoading ? (
											<div style={ { padding: '16px', textAlign: 'center' } }>
												<Spinner />
											</div>
										) : ( pickerPosts || [] ).length === 0 ? (
											<p style={ { padding: '12px', margin: 0, fontSize: '12px', color: '#637381' } }>
												No matching published posts found.
											</p>
										) : (
											( pickerPosts || [] ).map( ( post ) => {
												const isSelected = safeManualIds.includes( post.id );
												const postTitle = stripHtml( post.title?.rendered ) || `(Untitled #${ post.id })`;
												const catNames = getPostCategoryNames( post ).join( ', ' );

												return (
													<div
														key={ post.id }
														style={ {
															display: 'flex',
															alignItems: 'center',
															justifyContent: 'space-between',
															gap: '8px',
															padding: '8px 10px',
															borderBottom: '1px solid #f0f0f1',
															backgroundColor: isSelected ? '#f8fafc' : '#ffffff',
														} }
													>
														<div style={ { minWidth: 0, flex: 1 } }>
															<div style={ {
																fontSize: '12px',
																fontWeight: 600,
																color: '#1e1e1e',
																overflow: 'hidden',
																textOverflow: 'ellipsis',
																whiteSpace: 'nowrap',
															} } title={ postTitle }>
																{ postTitle }
															</div>
															<div style={ { fontSize: '11px', color: '#637381' } }>
																{ catNames ? `${ catNames } \u00b7 ` : '' }{ formatDate( post.date ) }
															</div>
														</div>
														<Button
															size="small"
															variant={ isSelected ? 'tertiary' : 'secondary' }
															disabled={ isSelected }
															onClick={ () => addPostId( post.id ) }
															style={ { flexShrink: 0 } }
														>
															{ isSelected ? 'Added' : '+ Add' }
														</Button>
													</div>
												);
											} )
										) }
									</div>
								</div>
							</Fragment>
						) : (
							<Fragment>
								<SelectControl
									label="Filter by Category"
									value={ selectedCategorySlug || '' }
									options={ categoryOptions }
									onChange={ ( value ) => setAttributes( { selectedCategorySlug: value } ) }
								/>
								<RangeControl
									label="Number of Posts"
									value={ numberOfPosts ?? 3 }
									onChange={ ( value ) => setAttributes( { numberOfPosts: value } ) }
									min={ 1 }
									max={ 9 }
								/>
								<SelectControl
									label="Order By"
									value={ orderBy || 'date' }
									options={ [
										{ label: 'Publish Date', value: 'date' },
										{ label: 'Post Title', value: 'title' },
										{ label: 'Random (Fresh on each visit)', value: 'rand' },
									] }
									onChange={ ( value ) => setAttributes( { orderBy: value } ) }
								/>
								{ orderBy !== 'rand' && (
									<SelectControl
										label="Sort Direction"
										value={ order || 'DESC' }
										options={ [
											{ label: 'Descending (Newest / Z-A)', value: 'DESC' },
											{ label: 'Ascending (Oldest / A-Z)', value: 'ASC' },
										] }
										onChange={ ( value ) => setAttributes( { order: value } ) }
									/>
								) }
							</Fragment>
						) }
					</PanelBody>

					<PanelBody title="Header Settings" initialOpen={ false }>
						<TextControl
							label="Eyebrow Label (Optional)"
							placeholder="e.g., Stay Informed"
							value={ eyebrow || '' }
							onChange={ ( value ) => setAttributes( { eyebrow: value } ) }
						/>
						<TextControl
							label="Section Title"
							value={ title || '' }
							onChange={ ( value ) => setAttributes( { title: value } ) }
						/>
						<TextareaControl
							label="Section Subtitle (Optional)"
							value={ subtitle || '' }
							onChange={ ( value ) => setAttributes( { subtitle: value } ) }
						/>
						<ToggleControl
							label="Show 'View All' Link"
							checked={ showViewAll ?? true }
							onChange={ ( value ) => setAttributes( { showViewAll: value } ) }
						/>
						{ showViewAll && (
							<Fragment>
								<TextControl
									label="Link Text"
									value={ viewAllText || 'View All Updates' }
									onChange={ ( value ) => setAttributes( { viewAllText: value } ) }
								/>
								<TextControl
									label="Link URL (Optional)"
									placeholder="Defaults to unfiltered /updates/ page"
									help="Leave blank to automatically link to the unfiltered Updates page."
									value={ viewAllUrl || '' }
									onChange={ ( value ) => setAttributes( { viewAllUrl: value } ) }
								/>
							</Fragment>
						) }
					</PanelBody>

					<PanelBody title="Layout & Card Display" initialOpen={ false }>
						<RangeControl
							label="Grid Columns (Desktop)"
							value={ columns ?? 3 }
							onChange={ ( value ) => setAttributes( { columns: value } ) }
							min={ 1 }
							max={ 4 }
						/>
						<SelectControl
							label="Background Style"
							value={ bgClass }
							options={ [
								{ label: 'Off-White (#f9f9f9)', value: 'off-white' },
								{ label: 'White (#ffffff)', value: 'white' },
								{ label: 'Transparent (Inherit)', value: 'transparent' },
							] }
							onChange={ ( value ) => setAttributes( { backgroundColor: value } ) }
						/>
						<ToggleControl
							label="Show Featured Image"
							checked={ showImage ?? true }
							onChange={ ( value ) => setAttributes( { showImage: value } ) }
						/>
						<ToggleControl
							label="Show Category Badge"
							checked={ showCategory ?? true }
							onChange={ ( value ) => setAttributes( { showCategory: value } ) }
						/>
						<ToggleControl
							label="Show Publish Date"
							checked={ showDate ?? true }
							onChange={ ( value ) => setAttributes( { showDate: value } ) }
						/>
						<ToggleControl
							label="Show Excerpt"
							checked={ showExcerpt ?? true }
							onChange={ ( value ) => setAttributes( { showExcerpt: value } ) }
						/>
						<TextControl
							label="Card CTA Label"
							value={ readMoreText || 'Read more' }
							onChange={ ( value ) => setAttributes( { readMoreText: value } ) }
						/>
					</PanelBody>
				</InspectorControls>

				<div { ...blockProps }>
					<div className="featured-updates-container">
						{ ( eyebrow || title || subtitle || showViewAll ) && (
							<div className="featured-updates-header">
								<div className="featured-updates-header-text">
									{ eyebrow && (
										<span className="featured-updates-eyebrow">{ eyebrow }</span>
									) }
									{ title && (
										<h2 className="featured-updates-title">{ title }</h2>
									) }
									{ subtitle && (
										<p className="featured-updates-subtitle">{ subtitle }</p>
									) }
								</div>

								{ showViewAll && (
									<div className="featured-updates-view-all">
										<span className="view-all-link">
											<span>{ viewAllText || 'View All Updates' }</span>
											<span aria-hidden="true">&rsaquo;</span>
										</span>
									</div>
								) }
							</div>
						) }

						{ isPreviewLoading ? (
							<div className="featured-updates-empty">
								<Spinner />
								<p>Loading featured updates preview...</p>
							</div>
						) : previewPosts.length > 0 ? (
							<div className={ `featured-updates-grid grid-cols-${ columns || 3 }` }>
								{ previewPosts.map( ( post ) => {
									const thumbUrl = getFeaturedImageUrl( post );
									const catNames = getPostCategoryNames( post );
									const postTitle = stripHtml( post.title?.rendered ) || '(Untitled)';
									const excerptText = trimWords( stripHtml( post.excerpt?.rendered ), 24 );

									return (
										<article
											key={ post.id }
											className="itm-post-card featured-update-card"
											style={ { pointerEvents: 'none' } }
										>
											{ showImage && (
												thumbUrl ? (
													<div className="itm-post-card__media featured-update-card__media">
														<img src={ thumbUrl } alt={ postTitle } />
													</div>
												) : (
													<div className="itm-post-card__placeholder-media featured-update-card__placeholder-media">
														<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
															<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
															<path d="M18 14h-8" />
															<path d="M15 18h-5" />
															<path d="M10 6h8v4h-8V6Z" />
														</svg>
													</div>
												)
											) }

											<div className="itm-post-card__body featured-update-card__body">
												{ ( ( showCategory && catNames.length > 0 ) || showDate ) && (
													<div className="itm-post-card__meta featured-update-card__meta">
														{ showCategory && catNames.length > 0 && (
															<div className="featured-update-card__categories">
																{ catNames.map( ( catName ) => (
																	<span key={ catName } className="itm-post-card__category">
																		{ catName }
																	</span>
																) ) }
															</div>
														) }
														{ showDate && (
															<span className="itm-post-card__date featured-update-card__date">
																{ formatDate( post.date ) }
															</span>
														) }
													</div>
												) }

												<h3 className="itm-post-card__title featured-update-card__title">
													{ postTitle }
												</h3>

												{ showExcerpt && excerptText && (
													<p className="itm-post-card__excerpt featured-update-card__excerpt">
														{ excerptText }
													</p>
												) }

												<div className="itm-post-card__footer featured-update-card__footer">
													<span className="featured-update-card__read-more">
														{ readMoreText || 'Read more' }
													</span>
												</div>
											</div>
										</article>
									);
								} ) }
							</div>
						) : (
							<div className="featured-updates-empty">
								<p style={ { margin: '0 0 8px', fontWeight: 600, color: '#212b36' } }>
									{ selectionMode === 'manual'
										? 'Select News or Newsletter Posts to Highlight'
										: 'No Published Posts Match This Filter' }
								</p>
								<p style={ { margin: 0, fontSize: '0.95rem', color: '#637381' } }>
									{ selectionMode === 'manual'
										? 'Open the Block Settings sidebar (Post Selection) to pick specific posts for your 3-column card grid, or switch to Latest Posts (Automatic).'
										: 'Choose "All Categories" or publish a post in the selected category.' }
								</p>
							</div>
						) }
					</div>
				</div>
			</Fragment>
		);
	},

	save() {
		return null; // Server-side rendered via featured_updates_block.php
	},
} );
