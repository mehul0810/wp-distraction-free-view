<?php
namespace WPDFV;

use WPDFV\Admin;
use WPDFV\Includes;

// Bailout, if accessed directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Loads and registers plugin functionality through WordPress hooks.
 *
 * @since 1.0.0
 */
final class Plugin {

	/**
	 * Registers functionality with WordPress hooks.
	 *
	 * @since  1.0.0
	 * @access public
	 *
	 * @return void
	 */
	public function register() {
		// Handle plugin activation and deactivation.
		register_activation_hook( WPDFV_PLUGIN_FILE, [ $this, 'activate' ] );
		register_deactivation_hook( WPDFV_PLUGIN_FILE, [ $this, 'deactivate' ] );

		// Register services used throughout the plugin.
		add_action( 'plugins_loaded', [ $this, 'register_services' ] );

		// Clear request-level caches when settings change outside the Settings API.
		add_action( 'add_option_wpdfv_settings', [ $this, 'invalidate_request_caches' ] );
		add_action( 'update_option_wpdfv_settings', [ $this, 'invalidate_request_caches' ] );
		add_action( 'delete_option_wpdfv_settings', [ $this, 'invalidate_request_caches' ] );
		add_action( 'switch_blog', [ $this, 'invalidate_request_caches' ] );

		// Load text domain.
		add_action( 'init', [ $this, 'load_plugin_textdomain' ] );
	}

	/**
	 * Clears request-level caches affected by settings changes.
	 *
	 * @since 1.8.0
	 *
	 * @return void
	 */
	public function invalidate_request_caches() {
		Includes\Reader::invalidate_request_cache();
		Includes\Templates::invalidate_request_cache();
	}

	/**
	 * Registers the individual services of the plugin.
	 *
	 * @since  1.0.0
	 * @access public
	 *
	 * @return void
	 */
	public function register_services() {
		// Load Admin Files.
		new Admin\Actions();
		new Admin\ContentSettings();
		new Admin\Filters();
		new Admin\Settings();
		new Admin\Upgrades();

		// Load Frontend Files.
		new Includes\Actions();
		new Includes\Abilities();
		new Includes\Blocks();
		new Includes\DiscoveryMetadata();
		new Includes\Filters();
		new Includes\Templates();
		new Includes\Shortcodes\Main();
	}

	/**
	 * Loads the plugin's translated strings.
	 *
	 * @since  1.0.0
	 * @access public
	 *
	 * @return void
	 */
	public function load_plugin_textdomain() {
		load_plugin_textdomain(
			'wp-distraction-free-view',
			false,
			dirname( plugin_basename( WPDFV_PLUGIN_FILE ) ) . '/languages/'
		);
	}

	/**
	 * Handles activation procedures during installation and updates.
	 *
	 * @since  1.0.0
	 * @access public
	 *
	 * @param bool $network_wide Optional. Whether the plugin is being enabled on
	 *                           all network sites or a single site. Default false.
	 *
	 * @return void
	 */
	public function activate( $network_wide = false ) {
		if ( is_multisite() && $network_wide ) {
			$this->activate_network();
			return;
		}

		$this->activate_site();
	}

	/**
	 * Initialize options for a single site.
	 *
	 * Existing installs must not be marked as current during activation before
	 * the upgrade runner has a chance to migrate legacy option data on init.
	 *
	 * @since 1.7.0
	 *
	 * @return void
	 */
	private function activate_site() {
		$has_settings        = false !== get_option( 'wpdfv_settings', false );
		$has_legacy_settings = false !== get_option( 'wpdfv_general', false );

		if ( ! $has_settings && ! $has_legacy_settings ) {
			$defaults = Includes\Reader::get_default_settings();
			unset( $defaults['button_text'], $defaults['exit_button_text'] );
			update_option( 'wpdfv_settings', $defaults, false );
			update_option( 'wpdfv_version', WPDFV_VERSION, false );
			return;
		}

		if ( false === get_option( 'wpdfv_version', false ) ) {
			update_option( 'wpdfv_version', '1.0.0', false );
		}
	}

	/**
	 * Initialize options across a multisite network in bounded batches.
	 *
	 * @since 1.7.0
	 *
	 * @return void
	 */
	private function activate_network() {
		$number = 100;
		$offset = 0;

		do {
			$site_ids = get_sites(
				[
					'fields'     => 'ids',
					'number'     => $number,
					'offset'     => $offset,
					'network_id' => get_current_network_id(),
				]
			);

			foreach ( $site_ids as $site_id ) {
				switch_to_blog( $site_id );
				$this->activate_site();
				restore_current_blog();
			}

			$offset += $number;
		} while ( count( $site_ids ) === $number );
	}

	/**
	 * Handles deactivation procedures.
	 *
	 * @since  1.0.0
	 * @access public
	 *
	 * @return void
	 */
	public function deactivate() {}
}
