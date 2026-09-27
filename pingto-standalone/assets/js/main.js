/**
 * Pingto front-end interactions. Vanilla JS, no dependencies, loaded deferred.
 */
( function () {
	'use strict';

	const doc = document;
	const body = doc.body;
	const reduceMotion = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

	// Tells the inline failsafe in <head> that the script ran.
	window.pingtoReady = true;

	/* Header state on scroll + back-to-top + sticky mobile CTA ------------ */
	const header = doc.querySelector( '[data-header]' );
	const toTop = doc.querySelector( '[data-to-top]' );
	const stickyCta = doc.querySelector( '[data-sticky-cta]' );
	const hero = doc.querySelector( '.pt-hero' );
	const download = doc.getElementById( 'download' );
	let downloadVisible = false;
	let ticking = false;
	let heroBottom = 500;
	const state = {};

	// Layout is read only on load/resize — never inside the scroll handler.
	function measure() {
		heroBottom = hero ? hero.offsetTop + hero.offsetHeight - 80 : 500;
	}

	// Toggle a class only when the value changes (avoids needless style recalcs).
	function set( key, el, cls, on ) {
		if ( state[ key ] !== on ) {
			state[ key ] = on;
			el.classList.toggle( cls, on );
			return true;
		}
		return false;
	}

	function onScroll() {
		const y = window.scrollY;

		if ( header ) {
			set( 'header', header, 'is-scrolled', y > 12 );
		}

		if ( toTop ) {
			set( 'top', toTop, 'is-visible', y > 700 );
		}

		if ( stickyCta ) {
			const show = y > heroBottom && ! downloadVisible;
			if ( set( 'cta', stickyCta, 'is-visible', show ) ) {
				stickyCta.inert = ! show;
				body.classList.toggle( 'pt-has-sticky-cta', show );
			}
		}

		ticking = false;
	}

	measure();
	window.addEventListener( 'resize', function () {
		measure();
		onScroll();
	}, { passive: true } );
	window.addEventListener( 'load', measure );

	window.addEventListener( 'scroll', function () {
		if ( ! ticking ) {
			window.requestAnimationFrame( onScroll );
			ticking = true;
		}
	}, { passive: true } );
	onScroll();

	if ( toTop ) {
		toTop.addEventListener( 'click', function () {
			window.scrollTo( { top: 0, behavior: reduceMotion ? 'auto' : 'smooth' } );
		} );
	}

	// Hide the sticky CTA while the download section itself is on screen.
	if ( stickyCta && download && 'IntersectionObserver' in window ) {
		new IntersectionObserver( function ( entries ) {
			downloadVisible = entries[ 0 ].isIntersecting;
			onScroll();
		} ).observe( download );
	}

	/* Mobile drawer ------------------------------------------------------- */
	const drawer = doc.querySelector( '[data-drawer]' );
	const toggle = doc.querySelector( '[data-drawer-toggle]' );
	let lastFocus = null;

	function setDrawer( open ) {
		if ( ! drawer || ! toggle ) {
			return;
		}
		drawer.classList.toggle( 'is-open', open );
		drawer.inert = ! open;
		toggle.setAttribute( 'aria-expanded', open ? 'true' : 'false' );
		body.classList.toggle( 'pt-menu-open', open );

		if ( open ) {
			lastFocus = doc.activeElement;
			const first = drawer.querySelector( '.pt-drawer__close' );
			if ( first ) {
				first.focus();
			}
		} else if ( lastFocus ) {
			lastFocus.focus();
		}
	}

	if ( drawer && toggle ) {
		toggle.addEventListener( 'click', function () {
			setDrawer( ! drawer.classList.contains( 'is-open' ) );
		} );

		drawer.addEventListener( 'click', function ( e ) {
			if ( e.target.closest( '[data-drawer-close]' ) || e.target.closest( 'a[href*="#"]' ) ) {
				setDrawer( false );
			}
		} );

		doc.addEventListener( 'keydown', function ( e ) {
			if ( ! drawer.classList.contains( 'is-open' ) ) {
				return;
			}
			if ( 'Escape' === e.key ) {
				setDrawer( false );
				return;
			}
			// Keep focus inside the drawer.
			if ( 'Tab' === e.key ) {
				const focusables = drawer.querySelectorAll( 'a[href], button:not([disabled])' );
				const first = focusables[ 0 ];
				const last = focusables[ focusables.length - 1 ];
				if ( e.shiftKey && doc.activeElement === first ) {
					e.preventDefault();
					last.focus();
				} else if ( ! e.shiftKey && doc.activeElement === last ) {
					e.preventDefault();
					first.focus();
				}
			}
		} );

		window.addEventListener( 'resize', function () {
			if ( window.innerWidth > 1024 && drawer.classList.contains( 'is-open' ) ) {
				setDrawer( false );
			}
		} );
	}

	/* Reveal on scroll ----------------------------------------------------- */
	const revealItems = doc.querySelectorAll( '[data-reveal]' );

	if ( revealItems.length ) {
		if ( ! ( 'IntersectionObserver' in window ) || reduceMotion ) {
			revealItems.forEach( function ( el ) {
				el.classList.add( 'is-visible' );
			} );
		} else {
			const revealer = new IntersectionObserver( function ( entries, obs ) {
				entries.forEach( function ( entry ) {
					if ( entry.isIntersecting ) {
						entry.target.classList.add( 'is-visible' );
						obs.unobserve( entry.target );
					}
				} );
			}, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 } );

			revealItems.forEach( function ( el ) {
				revealer.observe( el );
			} );
		}
	}

	/* Scroll spy for one-page menu links ----------------------------------- */
	const spyLinks = Array.prototype.slice.call( doc.querySelectorAll( '.pt-menu a, .pt-drawer__menu a' ) ).filter( function ( a ) {
		const url = new URL( a.href, window.location.href );
		return url.hash && url.pathname === window.location.pathname && doc.getElementById( url.hash.slice( 1 ) );
	} );

	if ( spyLinks.length && 'IntersectionObserver' in window ) {
		const map = {};
		spyLinks.forEach( function ( a ) {
			const id = new URL( a.href ).hash.slice( 1 );
			( map[ id ] = map[ id ] || [] ).push( a );
		} );

		const spy = new IntersectionObserver( function ( entries ) {
			entries.forEach( function ( entry ) {
				if ( ! entry.isIntersecting ) {
					return;
				}
				spyLinks.forEach( function ( a ) {
					a.parentElement.classList.remove( 'is-active', 'current-menu-item' );
				} );
				// Only one highlighted item: drop the server-side "current page" mark while a section is active.
				doc.querySelectorAll( '.pt-menu .current-menu-item, .pt-drawer__menu .current-menu-item' ).forEach( function ( li ) {
					li.classList.remove( 'current-menu-item' );
				} );
				( map[ entry.target.id ] || [] ).forEach( function ( a ) {
					a.parentElement.classList.add( 'is-active' );
				} );
			} );
		}, { rootMargin: '-45% 0px -50% 0px' } );

		Object.keys( map ).forEach( function ( id ) {
			spy.observe( doc.getElementById( id ) );
		} );
	}

	/* FAQ accordion -------------------------------------------------------- */
	doc.querySelectorAll( '[data-accordion]' ).forEach( function ( acc ) {
		acc.addEventListener( 'click', function ( e ) {
			const btn = e.target.closest( '.pt-accordion__btn' );
			if ( ! btn ) {
				return;
			}
			const item = btn.closest( '.pt-accordion__item' );
			const open = ! item.classList.contains( 'is-open' );

			acc.querySelectorAll( '.pt-accordion__item.is-open' ).forEach( function ( other ) {
				if ( other !== item ) {
					other.classList.remove( 'is-open' );
					other.querySelector( '.pt-accordion__btn' ).setAttribute( 'aria-expanded', 'false' );
				}
			} );

			item.classList.toggle( 'is-open', open );
			btn.setAttribute( 'aria-expanded', open ? 'true' : 'false' );
		} );
	} );

	/* App preview: power toggle + server switch ---------------------------- */
	doc.querySelectorAll( '[data-app]' ).forEach( function ( app ) {
		const power = app.querySelector( '[data-app-power]' );
		const status = app.querySelector( '.pt-app__status strong' );
		const serverLabel = app.querySelector( '[data-app-server]' );
		const pingValue = app.querySelectorAll( '[data-app-stat]' )[ 2 ];
		const stats = app.querySelectorAll( '[data-app-stat]' );

		if ( power ) {
			power.addEventListener( 'click', function () {
				const on = 'true' !== power.getAttribute( 'aria-pressed' );
				power.setAttribute( 'aria-pressed', on ? 'true' : 'false' );
				app.classList.toggle( 'is-off', ! on );
				if ( status ) {
					status.textContent = on ? status.dataset.on : status.dataset.off;
				}
				stats.forEach( function ( dd ) {
					dd.textContent = on ? dd.dataset.appStat : '—';
				} );
			} );
		}

		app.querySelectorAll( '[data-app-server-btn]' ).forEach( function ( btn ) {
			btn.addEventListener( 'click', function () {
				app.querySelectorAll( '[data-app-server-btn]' ).forEach( function ( b ) {
					b.classList.remove( 'is-active' );
					b.setAttribute( 'aria-pressed', 'false' );
				} );
				btn.classList.add( 'is-active' );
				btn.setAttribute( 'aria-pressed', 'true' );
				if ( serverLabel ) {
					serverLabel.textContent = btn.querySelector( '.pt-app__server-name' ).textContent;
				}
				if ( pingValue ) {
					pingValue.dataset.appStat = btn.dataset.ping + ' ms';
					if ( 'true' === power.getAttribute( 'aria-pressed' ) ) {
						pingValue.textContent = pingValue.dataset.appStat;
					}
				}
			} );
		} );
	} );
}() );
