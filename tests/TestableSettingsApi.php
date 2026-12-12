<?php
/**
 * Testable settings API wrapper.
 *
 * @package WPDistractionFreeView
 */

namespace WPDFV\Tests;

use WPDFV\Admin\SettingsApi;

/**
 * Exposes protected settings API methods for focused unit tests.
 */
class TestableSettingsApi extends SettingsApi {
	/** Simulate the lock in focused PHP shim tests. */
	protected function acquire_settings_lock() {
		if ( ! empty( $GLOBALS['wpdfv_test_settings_lock'] ) ) {
			return false;
		}
		$GLOBALS['wpdfv_test_settings_lock'] = true;
		return 'test-lock';
	}

	/** Release the simulated lock. */
	protected function release_settings_lock( $token ) {
		$GLOBALS['wpdfv_test_settings_lock'] = false;
	}

	/**
	 * Expose More Plugins data.
	 *
	 * @return array
	 */
	public function get_more_plugins_for_tests() {
		return $this->get_more_plugins();
	}

	/**
	 * Expose public post type options.
	 *
	 * @return array
	 */
	public function get_public_post_types_for_tests() {
		return $this->get_public_post_types();
	}

	/**
	 * Expose installed plugin data.
	 *
	 * @return array
	 */
	public function get_installed_plugins_for_tests() {
		return $this->get_installed_plugins();
	}

	/**
	 * Activate a free companion plugin from the test catalog.
	 *
	 * @param string $slug Plugin slug.
	 *
	 * @return true|\WP_Error
	 */
	public function activate_free_plugin_for_tests( $slug ) {
		$catalog = $this->get_free_plugin_catalog();

		return $this->activate_free_plugin( $catalog[ $slug ] );
	}

	/** Handle a requested More Plugins action through its real capability check. */
	public function handle_plugin_action_for_tests( $slug, $action ) {
		$request = new \WP_REST_Request();
		$request->set_param( 'slug', $slug );
		$request->set_param( 'action', $action );
		return $this->handle_plugin_action( $request );
	}
}
