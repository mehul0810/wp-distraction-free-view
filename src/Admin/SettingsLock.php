<?php
/**
 * Shared lock and cache refresh for Reader settings mutations.
 *
 * @package WPDistractionFreeView
 */

namespace WPDFV\Admin;

use WPDFV\Includes\Reader;
use WPDFV\Includes\Templates;

class SettingsLock {
	/**
	 * Acquire the site's lock for a settings option.
	 *
	 * @param string $settings_key Settings option name.
	 * @return string|false Lock token, or false when another request owns it.
	 */
	public static function acquire( $settings_key ) {
		global $wpdb;
		$name   = $settings_key . '_lock';
		$token  = sprintf( '%010d:%s', time(), wp_generate_uuid4() );
		$cutoff = sprintf( '%010d:', time() - 900 );
		// Recover locks left by terminated requests after fifteen minutes.
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name = %s AND option_value < %s", $name, $cutoff ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Atomic lock operations require database access.
		$previous = $wpdb->suppress_errors( true );
		try {
			$inserted = $wpdb->insert(
				$wpdb->options,
				[
					'option_name'  => $name,
					'option_value' => $token,
					'autoload'     => 'no',
				],
				[ '%s', '%s', '%s' ]
			); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- The unique name provides atomic lock acquisition.
		} finally {
			$wpdb->suppress_errors( $previous );
		}
		return 1 === $inserted ? $token : false;
	}

	/**
	 * Release the caller's own lock.
	 *
	 * @param string $settings_key Settings option name.
	 * @param string $token Lock token.
	 * @return void
	 */
	public static function release( $settings_key, $token ) {
		global $wpdb;
		$wpdb->delete(
			$wpdb->options,
			[
				'option_name'  => $settings_key . '_lock',
				'option_value' => $token,
			],
			[ '%s', '%s' ]
		); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Delete only this request's lock.
	}

	/**
	 * Refresh options that may have been read before the lock was acquired.
	 *
	 * @param string $settings_key Settings option name.
	 * @return void
	 */
	public static function refresh( $settings_key ) {
		foreach ( [ $settings_key, 'wpdfv_version', 'wpdfv_general', 'alloptions', 'notoptions' ] as $key ) {
			wp_cache_delete( $key, 'options' );
		}
		Reader::invalidate_request_cache();
		Templates::invalidate_request_cache();
	}
}
