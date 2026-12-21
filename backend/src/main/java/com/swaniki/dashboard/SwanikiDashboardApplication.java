package com.swaniki.dashboard;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SwanikiDashboardApplication {

	public static void main(String[] args) {
		SpringApplication.run(SwanikiDashboardApplication.class, args);
	}

}
